import * as THREE from 'three';
import type { GraphicsQuality } from '../app/settings';
import type { FacilityId } from '../game/facilities';
import type { Economy, UpgradeId, UpgradeLevels } from '../game/types';
import type { WorldLook } from '../game/world';
import { currentHour, type DayNightMode } from '../shared/timeOfDay';
import { CameraRig, type CameraViewId } from './camera';
import { atmosphereAt, createAtmosphere, lightDirection } from './daylight';
import { CannonSpray, GlowLayer, Snowfall } from './effects';
import { createTerrainMaterial, HeightField } from './heightfield';
import { expansionAnchor, LIFT_ENTRIES, PISTE_ENTRIES, ResortExpansion, type ProjectSnapshot } from './expansion';
import { BUILD_SITES, CHAIRLIFT, GONDOLA, PISTE_BEGINNER, pisteCurve, SPOTS, TBAR } from './layout';
import { buildConstructionSite, TBarLift } from './lifts';
import { disposeMaterialCache, setNightLevel } from './materials';
import { mulberry32 } from './noise';
import { disposeObject } from './parts';
import { Piste } from './piste';
import { QUALITY_PRESETS, type QualityPreset } from './quality';
import { buildForest, buildRocks, Sky, Stars } from './scenery';
import { seasonUniforms, snowLineFor, type ZoneHeights } from './season';
import { SkierSystem } from './skiers';
import { StaffCrowd, staffSpots, type StaffSnapshot } from './staff';
import { buildCars, buildKiosk, buildMarketing, buildParking, buildTalstation, buildTicketOffice } from './structures';
import { GroomerFleet, SnowCannons, Traffic } from './vehicles';
import { buildRoads, buildVillage, roadPolyline } from './village';

export interface RendererOptions {
  quality: GraphicsQuality;
  snowEffects: boolean;
  batterySaver: boolean;
  dayNight: DayNightMode;
  onFailure: (message: string) => void;
  onFps?: (fps: number) => void;
  onSelect?: (id: FacilityId | null) => void;
  onCameraView?: (id: CameraViewId | null) => void;
}

export interface WorldSnapshot {
  upgrades: UpgradeLevels;
  economy: Economy;
  snowDepth: number;
  /** Running construction projects (Phase 04). */
  projects?: ProjectSnapshot[];
  /** Facilities whose requirements are met (plot shown as available). */
  unlocked?: Partial<Record<UpgradeId, boolean>>;
  /** Staff per visible role (Phase 05). */
  staff?: StaffSnapshot;
  /** Season, weather and zone snow for the visuals (Phase 06). */
  look?: WorldLook;
}

/** Sky and haze colour of fog, rain and storm days (Phase 06). */
const STORM_SKY = new THREE.Color('#b4bfca');

/** Height of the tap zone of a built facility or construction site (m). */
const SITE_PROXY_HEIGHT = 7;
const CAR_COLORS = ['#c8352e', '#e8e8ea', '#1d2f4f', '#4c5a6b', '#2f6fd6', '#111418', '#9aa5b1', '#d6ae5b'];

/**
 * Checks for WebGL 2 support without keeping a context alive. Three.js r163+
 * renders with WebGL 2 only, so a WebGL 1-only device must use the 2D view.
 */
export function isWebGLAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

/** Ground anchor of each facility (highlight ring, purchase effect, tests). */
function facilityAnchor(id: FacilityId): THREE.Vector2 {
  switch (id) {
    case 'talstation':
      return SPOTS.talstation;
    case 'tbar':
      return TBAR.bottom;
    case 'beginner_piste':
      return new THREE.Vector2(-8, -2);
    case 'grooming':
      return SPOTS.garage;
    case 'snowmaking':
      return new THREE.Vector2(-9, -12);
    case 'ticket_office':
      return SPOTS.ticket;
    case 'kiosk':
      return SPOTS.kiosk;
    case 'marketing':
      return new THREE.Vector2(SPOTS.flags.x + 6, SPOTS.flags.y);
    case 'parking':
      return new THREE.Vector2(SPOTS.parking.x, SPOTS.parking.y + 6);
    default:
      return expansionAnchor(id) ?? SPOTS.talstation;
  }
}

const UPGRADE_FACILITY: Record<UpgradeId, FacilityId> = {
  lift_capacity: 'tbar',
  piste_grooming: 'beginner_piste',
  snowmaking: 'snowmaking',
  ticket_office: 'ticket_office',
  kiosk: 'kiosk',
  marketing: 'marketing',
  parking: 'parking',
  chairlift: 'chairlift',
  blue_piste: 'blue_piste',
  larch_lift: 'larch_lift',
  larch_piste: 'larch_piste',
  express_lift: 'express_lift',
  red_piste: 'red_piste',
  gondola: 'gondola',
  black_piste: 'black_piste',
  restaurant: 'restaurant',
  mountain_hut: 'mountain_hut',
  panorama_restaurant: 'panorama_restaurant',
  guesthouse: 'guesthouse',
  hotel: 'hotel',
  rental: 'rental',
  ski_school: 'ski_school',
  souvenir_shop: 'souvenir_shop',
  workshop: 'workshop',
  vehicle_hall: 'vehicle_hall',
  parking_garage: 'parking_garage',
  groomer_compact: 'grooming',
  groomer_winch: 'grooming',
  snowmobile: 'grooming',
  service_vehicle: 'workshop',
  hiking_trails: 'hiking_trails',
  bike_trails: 'bike_trails',
  bike_rental: 'bike_rental',
  viewing_platform: 'viewing_platform',
  summer_toboggan: 'summer_toboggan',
  weather_station: 'weather_station',
  water_reservoir: 'water_reservoir',
  snowmaking_hp: 'snowmaking',
  wind_protection: 'wind_protection',
  avalanche_protection: 'avalanche_protection',
  rescue_station: 'rescue_station',
};

/**
 * Owns the Three.js scene. Reads snapshots of the simulation, never mutates
 * game state. All game logic lives in src/game.
 */
export class GameRenderer {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private rig: CameraRig;
  private preset: QualityPreset;
  private hf: HeightField;
  private terrain: THREE.Mesh;
  private beginner: Piste;
  private tbar: TBarLift;
  private expansion: ResortExpansion;
  private skiers: SkierSystem;
  private groomers: GroomerFleet;
  private staff: StaffCrowd;
  private cannons: SnowCannons | null = null;
  private snowfall: Snowfall;
  private spray: CannonSpray;
  private glow: GlowLayer;
  private sky: Sky;
  private stars: Stars;
  private sun: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private fog: THREE.Fog;
  private atmosphere = createAtmosphere();
  private lightDir = new THREE.Vector3();
  private traffic: Traffic;
  private dynamic: Record<string, THREE.Object3D | null> = {};
  private banners: THREE.Mesh[] = [];
  private cars: THREE.InstancedMesh;
  private carSlots: THREE.Vector3[] = [];
  private levels: Partial<UpgradeLevels> = {};
  private snapshot: WorldSnapshot | null = null;
  private frame = 0;
  /** Height (px) of UI covering the bottom of the world, e.g. the phone panel. */
  private insetTarget = 0;
  private inset = 0;
  private lastTime = 0;
  private elapsed = 0;
  private accumulator = 0;
  private fpsFrames = 0;
  private fpsTime = 0;
  private lastFps = 0;
  private resizeObserver: ResizeObserver;
  private disposed = false;
  private fxRings: { mesh: THREE.Mesh; age: number }[] = [];
  private snowEffects: boolean;
  private batterySaver: boolean;
  private dayNight: DayNightMode;
  private snowIntensity = 0.4;
  /** Phase 06 season visuals: zone heights (valley, mountain, summit) and targets. */
  private zoneHeights: ZoneHeights = [0, 0, 0];
  private snowLineTarget = -1000;
  private autumnTarget = 0;
  private fogTarget = 0;
  private fogLevel = 0;
  private flakeDir = new THREE.Vector3();
  private agentScale = 14;
  private hour = 11;
  private pickables = new THREE.Group();
  private siteProxies = new Map<string, THREE.Mesh>();
  private raycaster = new THREE.Raycaster();
  private pointers = new Map<number, { x: number; y: number; t: number }>();
  private multiTouch = false;
  private selected: FacilityId | null = null;
  private highlight: THREE.Mesh;
  private renderScale = 1;
  private scaleTimer = 0;

  constructor(private container: HTMLElement, private options: RendererOptions) {
    this.preset = QUALITY_PRESETS[options.quality];
    this.snowEffects = options.snowEffects;
    this.batterySaver = options.batterySaver;
    this.dayNight = options.dayNight;

    this.renderer = new THREE.WebGLRenderer({
      antialias: this.preset.antialias,
      powerPreference: this.preset.powerPreference,
      failIfMajorPerformanceCaveat: false,
    });
    this.applyPixelRatio();
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = this.preset.shadows;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.domElement.className = 'world-canvas';
    this.renderer.domElement.setAttribute('aria-label', 'Skigebiet in 3D – ziehen zum Verschieben, zwei Finger zum Zoomen und Drehen, antippen für Details');
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);

    this.camera = new THREE.PerspectiveCamera(42, 1, 0.5, 3200);
    this.fog = new THREE.Fog('#c4d8ea', 260, 1350);
    this.scene.fog = this.fog;

    // lights
    this.hemi = new THREE.HemisphereLight('#cfe3ff', '#5d6b7c', 1.25);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#fff0da', 2.6);
    this.sun.castShadow = this.preset.shadows;
    if (this.preset.shadows) {
      this.sun.shadow.mapSize.set(this.preset.shadowMapSize, this.preset.shadowMapSize);
      this.sun.shadow.bias = -0.0006;
      this.sun.shadow.normalBias = 0.05;
      this.sun.shadow.camera.near = 10;
      this.sun.shadow.camera.far = 420;
    }
    this.scene.add(this.sun, this.sun.target);

    // landscape
    this.hf = new HeightField(this.preset.terrainSegments);
    this.zoneHeights = [this.hf.heightAt(TBAR.bottom.x, TBAR.bottom.y), this.hf.heightAt(CHAIRLIFT.top.x, CHAIRLIFT.top.y), this.hf.heightAt(GONDOLA.top.x, GONDOLA.top.y)];
    const terrainMaterial = createTerrainMaterial();
    this.terrain = new THREE.Mesh(this.hf.buildGeometry(), terrainMaterial);
    this.terrain.receiveShadow = true;
    this.terrain.castShadow = this.preset.shadows;
    this.scene.add(this.terrain);
    const horizon = new THREE.Mesh(this.hf.buildHorizonGeometry(this.preset.horizonSteps, this.preset.horizonStride), terrainMaterial);
    horizon.receiveShadow = false;
    this.scene.add(horizon);
    this.sky = new Sky();
    this.scene.add(this.sky.mesh);
    this.stars = new Stars(this.preset.stars);
    this.scene.add(this.stars.points);
    const forest = buildForest(this.hf, this.preset.trees, this.preset.treeSegments);
    forest.name = 'forest';
    this.scene.add(forest);
    const rocks = buildRocks(this.hf, this.preset.rocks);
    rocks.name = 'rocks';
    this.scene.add(rocks);

    // village and infrastructure
    const village = buildVillage(this.hf);
    village.group.name = 'village';
    this.scene.add(village.group);
    const roads = buildRoads(this.hf);
    roads.name = 'roads';
    this.scene.add(roads);
    const talstation = buildTalstation(this.hf);
    talstation.name = 'talstation';
    this.scene.add(talstation);

    this.beginner = new Piste(this.hf, PISTE_BEGINNER, true);
    this.beginner.group.name = 'piste-beginner';
    this.scene.add(this.beginner.group);
    this.tbar = new TBarLift(this.hf);
    this.tbar.group.name = 'tbar';
    this.scene.add(this.tbar.group);

    this.expansion = new ResortExpansion(this.hf, this.beginner);
    this.expansion.group.name = 'expansion';
    this.scene.add(this.expansion.group);

    this.skiers = new SkierSystem(this.hf, this.expansion.skierWorld(this.tbar), this.preset.maxSkiers);
    this.skiers.group.name = 'skiers';
    this.scene.add(this.skiers.group);
    this.groomers = new GroomerFleet(this.hf);
    this.groomers.group.name = 'groomers';
    this.scene.add(this.groomers.group);
    this.staff = new StaffCrowd(this.hf, this.preset.maxStaff);
    this.scene.add(this.staff.group);

    this.cars = buildCars(60);
    this.scene.add(this.cars);
    this.traffic = new Traffic(this.hf, roadPolyline(), this.cars.geometry, this.preset.traffic);
    this.traffic.setCount(this.preset.traffic, CAR_COLORS);
    this.scene.add(this.traffic.mesh);

    this.snowfall = new Snowfall(this.preset.snowflakes);
    this.scene.add(this.snowfall.points);
    this.spray = new CannonSpray(this.preset.sprayParticles);
    this.scene.add(this.spray.points);
    this.glow = new GlowLayer([...village.lamps, ...this.beginner.lamps]);
    this.scene.add(this.glow.points);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1, 0.06, 6, 48),
      new THREE.MeshBasicMaterial({ color: '#f3cf7a', transparent: true, opacity: 0.95, toneMapped: false, depthTest: false }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.renderOrder = 10;
    ring.visible = false;
    this.highlight = ring;
    this.scene.add(ring);

    this.buildPickProxies();

    this.rig = new CameraRig(this.camera, this.renderer.domElement, this.hf);
    this.rig.onUserInput = () => this.options.onCameraView?.(null);
    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', this.onPointerDown);
    el.addEventListener('pointerup', this.onPointerUp);
    el.addEventListener('pointercancel', this.onPointerCancel);
    el.addEventListener('contextmenu', this.onContextMenu);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
    this.rig.goTo('overview', true);
    this.updateAtmosphere();
    this.renderer.setAnimationLoop(this.loop);
  }

  private applyPixelRatio(): void {
    const base = Math.min(window.devicePixelRatio || 1, this.preset.maxPixelRatio);
    this.renderer.setPixelRatio(Math.max(0.5, base * this.renderScale));
  }

  private onContextLost = (event: Event) => {
    event.preventDefault();
    this.options.onFailure('Die 3D-Grafik wurde vom Gerät zurückgesetzt (WebGL-Kontext verloren).');
  };

  private onContextMenu = (e: Event) => e.preventDefault();

  // ------------------------------------------------------------- picking

  private proxyBox(id: FacilityId, x: number, z: number, w: number, h: number, d: number, yaw = 0, lift = 0): THREE.Mesh {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d));
    mesh.position.set(x, this.hf.heightAt(x, z) + h / 2 + lift, z);
    mesh.rotation.y = yaw;
    mesh.userData.facility = id;
    this.pickables.add(mesh);
    return mesh;
  }

  /**
   * A free plot is flat – its tap zone must not stand in front of the
   * buildings behind it. Sites with a building or a construction site get a
   * full-height zone.
   */
  private updateSiteProxies(upgrades: UpgradeLevels, projects: { id: string }[]): void {
    for (const site of Object.values(BUILD_SITES)) {
      const mesh = this.siteProxies.get(site.id);
      if (!mesh) continue;
      const tall = upgrades[site.id] > 0 || projects.some((p) => p.id === site.id);
      const h = tall ? SITE_PROXY_HEIGHT : 1.2;
      mesh.scale.y = h / SITE_PROXY_HEIGHT;
      mesh.position.y = this.hf.heightAt(site.x, site.z) + h / 2;
      mesh.updateMatrixWorld(true);
    }
  }

  /** Boxes following a line (lifts, pistes) so slopes are covered tightly. */
  private proxyAlong(id: FacilityId, pts: THREE.Vector3[], width: number, height: number, lift = 0): void {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, len + 0.5));
      const ya = this.hf.heightAt(a.x, a.z);
      const yb = this.hf.heightAt(b.x, b.z);
      mesh.position.set((a.x + b.x) / 2, (ya + yb) / 2 + height / 2 + lift - 0.5, (a.z + b.z) / 2);
      mesh.rotation.order = 'YXZ';
      mesh.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
      mesh.rotation.x = -Math.atan2(yb - ya, len);
      mesh.userData.facility = id;
      this.pickables.add(mesh);
    }
  }

  private linePoints(a: THREE.Vector2, b: THREE.Vector2, n: number): THREE.Vector3[] {
    const out: THREE.Vector3[] = [];
    for (let i = 0; i <= n; i++) {
      const p = new THREE.Vector2().lerpVectors(a, b, i / n);
      out.push(new THREE.Vector3(p.x, 0, p.y));
    }
    return out;
  }

  private buildPickProxies(): void {
    this.proxyBox('talstation', SPOTS.talstation.x, SPOTS.talstation.y, 12, 9, 8, 0.12);
    this.proxyAlong('tbar', this.linePoints(TBAR.bottom, TBAR.top, 8), 4, 6);
    for (const e of LIFT_ENTRIES) {
      const n = Math.max(6, Math.round(e.layout.bottom.distanceTo(e.layout.top) / 10));
      this.proxyAlong(e.facility, this.linePoints(e.layout.bottom, e.layout.top, n), e.layout.corridor * 2 + 2, e.key === 'gondola' ? 16 : 12);
    }
    const sample = (p: Piste) => p.center.points.filter((_, i) => i % 6 === 0);
    this.proxyAlong('beginner_piste', sample(this.beginner), PISTE_BEGINNER.width + 1, 2.2);
    for (const e of PISTE_ENTRIES) {
      const curve = pisteCurve(e.layout);
      const pts = curve.getSpacedPoints(Math.max(6, Math.round(curve.getLength() / 5)));
      this.proxyAlong(e.facility, pts, e.layout.width + 1, 2.2);
    }
    for (const site of Object.values(BUILD_SITES)) {
      this.siteProxies.set(site.id, this.proxyBox(site.id, site.x, site.z, site.w + 1, SITE_PROXY_HEIGHT, site.d + 1, site.rot));
    }
    this.proxyBox('grooming', SPOTS.garage.x, SPOTS.garage.y, 11, 6, 8, 0.35);
    this.proxyBox('ticket_office', SPOTS.ticket.x, SPOTS.ticket.y, 5, 4, 4, -0.2);
    this.proxyBox('kiosk', SPOTS.kiosk.x, SPOTS.kiosk.y + 1.5, 9, 4, 8, 0.35);
    this.proxyBox('marketing', SPOTS.flags.x + 6, SPOTS.flags.y - 1.5, 18, 6, 6, -0.25);
    this.proxyBox('marketing', SPOTS.billboard.x, SPOTS.billboard.y, 8, 6, 3, -0.15);
    this.proxyBox('parking', SPOTS.parking.x, SPOTS.parking.y + 8, 24, 2.5, 20);
    this.pickables.updateMatrixWorld(true);
  }

  private onPointerDown = (e: PointerEvent) => {
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now() });
    if (this.pointers.size > 1) this.multiTouch = true;
  };

  private onPointerCancel = (e: PointerEvent) => {
    this.pointers.delete(e.pointerId);
    if (this.pointers.size === 0) this.multiTouch = false;
  };

  private onPointerUp = (e: PointerEvent) => {
    const start = this.pointers.get(e.pointerId);
    this.pointers.delete(e.pointerId);
    const wasMulti = this.multiTouch;
    if (this.pointers.size === 0) this.multiTouch = false;
    if (!start || wasMulti || e.button > 0) return;
    const moved = Math.hypot(e.clientX - start.x, e.clientY - start.y);
    const slop = e.pointerType === 'touch' ? 10 : 6;
    if (moved > slop || performance.now() - start.t > 500) return;
    this.options.onSelect?.(this.pick(e.clientX, e.clientY));
  };

  /** Facility under a screen point (null = empty landscape). */
  pick(clientX: number, clientY: number): FacilityId | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const targets: THREE.Object3D[] = [this.pickables, this.groomers.group, this.expansion.snowmobiles.group, this.expansion.service.group];
    if (this.cannons) targets.push(this.cannons.group);
    const hits = this.raycaster.intersectObjects(targets, true);
    if (hits.length === 0) return null;
    // occlusion by mountains: ignore facilities hidden behind terrain
    const terrainHit = this.raycaster.intersectObject(this.terrain, false)[0];
    for (const hit of hits) {
      if (terrainHit && terrainHit.distance + 6 < hit.distance) break;
      let o: THREE.Object3D | null = hit.object;
      while (o && !o.userData.facility) o = o.parent;
      if (o?.userData.facility) return o.userData.facility as FacilityId;
    }
    return null;
  }

  /** Highlights the selected facility with a golden ring. */
  setSelected(id: FacilityId | null): void {
    this.selected = id;
    this.highlight.visible = id !== null;
    if (!id) return;
    const p = facilityAnchor(id);
    const site = BUILD_SITES[id as keyof typeof BUILD_SITES];
    const size = site ? Math.max(site.w, site.d) * 0.62 : id === 'parking' ? 14 : id === 'talstation' ? 9 : id.includes('piste') ? 7 : LIFT_ENTRIES.some((e) => e.facility === id) ? 6 : 4.5;
    this.highlight.scale.setScalar(size);
    this.highlight.position.set(p.x, this.hf.heightAt(p.x, p.y) + 0.5, p.y);
  }

  /** Screen position of a facility anchor (automation / tests). */
  projectFacility(id: FacilityId): { x: number; y: number; visible: boolean } {
    const a = facilityAnchor(id);
    const v = new THREE.Vector3(a.x, this.hf.heightAt(a.x, a.y) + 1.5, a.y).project(this.camera);
    const rect = this.renderer.domElement.getBoundingClientRect();
    return {
      x: rect.left + ((v.x + 1) / 2) * rect.width,
      y: rect.top + ((1 - v.y) / 2) * rect.height,
      visible: Math.abs(v.x) < 1 && Math.abs(v.y) < 1 && v.z < 1,
    };
  }

  // -------------------------------------------------------------- camera

  setView(id: CameraViewId, instant = false): void {
    this.rig.goTo(id, instant);
    this.options.onCameraView?.(id);
  }

  resetCamera(): void {
    this.setView('overview');
  }

  /** Flies the camera to a facility (automation, screenshots). */
  focusFacility(id: FacilityId, distance = 90): void {
    const p = facilityAnchor(id);
    this.rig.focus(new THREE.Vector3(p.x, this.hf.heightAt(p.x, p.y), p.y), distance);
    this.options.onCameraView?.(null);
  }

  focusSelected(): void {
    if (!this.selected) return;
    const p = facilityAnchor(this.selected);
    this.rig.focus(new THREE.Vector3(p.x, this.hf.heightAt(p.x, p.y), p.y), 90);
  }

  private resize(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.applyViewOffset();
    this.rig.setAspect(w / h);
  }

  /**
   * UI covering the bottom of the canvas (the management panel on phones).
   * The view is shifted so the scene centre sits in the visible part above it –
   * purely a projection offset, so picking and projection stay consistent.
   */
  setBottomInset(px: number): void {
    this.insetTarget = Number.isFinite(px) ? Math.max(0, px) : 0;
  }

  private applyViewOffset(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    const shift = Math.min(this.inset, h * 0.6) / 2;
    if (shift < 0.5) this.camera.clearViewOffset();
    else this.camera.setViewOffset(w, h, 0, shift, w, h);
    this.camera.updateProjectionMatrix();
  }

  setEffects(opts: { snowEffects: boolean; batterySaver: boolean; dayNight: DayNightMode }): void {
    this.snowEffects = opts.snowEffects;
    this.batterySaver = opts.batterySaver;
    this.dayNight = opts.dayNight;
    this.snowfall.points.visible = opts.snowEffects && this.snowIntensity > 0;
  }

  // ---------------------------------------------------------------- sync

  /** Apply the latest simulation snapshot. Cheap unless levels changed. */
  sync(snapshot: WorldSnapshot): void {
    this.snapshot = snapshot;
    const u = snapshot.upgrades;
    const changed = (id: UpgradeId) => this.levels[id] !== u[id];

    if (changed('ticket_office')) this.replaceDynamic('ticket', buildTicketOffice(this.hf, u.ticket_office));
    if (changed('kiosk')) {
      this.replaceDynamic('kiosk', u.kiosk > 0 ? buildKiosk(this.hf, u.kiosk) : buildConstructionSite(this.hf, new THREE.Vector2(SPOTS.kiosk.x, SPOTS.kiosk.y + 1), null, 'BAUPLATZ KIOSK', 0.35));
    }
    if (changed('marketing')) {
      const { group, banners } = buildMarketing(this.hf, u.marketing);
      this.banners = banners;
      this.replaceDynamic('marketing', group);
    }
    if (changed('parking')) {
      const { group, slots } = buildParking(this.hf, u.parking);
      this.carSlots = slots;
      this.replaceDynamic('parking', group);
      this.carFill = -1;
    }
    const structureChanged = this.expansion.sync({
      upgrades: u,
      economy: snapshot.economy,
      projects: snapshot.projects ?? [],
      unlocked: snapshot.unlocked ?? {},
    });
    this.updateSiteProxies(u, snapshot.projects ?? []);
    this.staff.configure(
      staffSpots(u, snapshot.projects ?? [], (id) => expansionAnchor(UPGRADE_FACILITY[id])),
      snapshot.staff?.counts ?? {},
    );
    if (structureChanged) {
      this.skiers.setWorld(this.expansion.skierWorld(this.tbar));
      this.rebuildGlow();
    }
    if (changed('snowmaking') || structureChanged) {
      if (this.cannons) {
        this.scene.remove(this.cannons.group);
        disposeObject(this.cannons.group);
      }
      this.cannons = new SnowCannons(this.hf, this.expansion.openPistes(), u.snowmaking);
      this.cannons.group.userData.facility = 'snowmaking';
      this.cannons.group.name = 'cannons';
      this.scene.add(this.cannons.group);
      this.spray.setNozzles(this.cannons.nozzles);
    }
    if (changed('piste_grooming') || changed('groomer_compact') || changed('groomer_winch') || structureChanged) {
      this.groomers.configure(this.expansion.groomerPlan(u));
      this.groomers.group.userData.facility = 'grooming';
      this.expansion.setGrooming(u.piste_grooming);
    }

    const eco = snapshot.economy;
    this.agentScale = Math.max(14, eco.demand / this.preset.maxSkiers);
    // visible skiers only for winter guests; summer guests ride the lifts and
    // show up at the summer facilities (Phase 06)
    const skiShare = eco.visitorsPerHour > 0 ? Math.max(0, 1 - eco.summerVisitors / eco.visitorsPerHour) : 1;
    const desired = (Math.max(eco.visitorsPerHour, Math.min(eco.demand, eco.visitorsPerHour * 1.6)) / this.agentScale) * skiShare;
    const runOf: Record<string, number> = {
      chairlift: (this.expansion.pistes.get('blue')?.center.length ?? 40 + this.beginner.center.length) / 4.4,
      larch: (this.expansion.pistes.get('larch_blue')?.center.length ?? 200) / 4.4,
      express: (this.expansion.pistes.get('red')?.center.length ?? 220) / 5,
      gondola: (this.expansion.pistes.get('black')?.center.length ?? 280) / 5.5,
    };
    const levelOf: Record<string, number> = { chairlift: u.chairlift, larch: u.larch_lift, express: u.express_lift, gondola: u.gondola };
    for (const lift of eco.lifts) {
      if (lift.id === 'tbar') {
        const cycle = this.tbar.rope.up.length / this.tbar.rope.speed + this.beginner.center.length / 3.4 + 9;
        this.tbar.configure(u.lift_capacity, lift.capacity / this.agentScale / cycle);
        continue;
      }
      const rig = this.expansion.rigs.get(lift.id as 'chairlift');
      if (!rig) continue;
      const cycle = rig.rope.up.length / rig.rope.speed + (runOf[lift.id] ?? 60) + 12;
      rig.configure(levelOf[lift.id] ?? 1, lift.usage / this.agentScale / cycle);
    }
    // the visible skiers represent the guest groups of the simulation
    const seg = (id: string) => eco.segments.find((x) => x.id === id)?.visitors ?? 0;
    const skillMix: [number, number, number] = [
      seg('beginners') + seg('families') * 0.6,
      seg('families') * 0.4 + seg('intermediate') * 0.6 + seg('tourists') * 0.7,
      seg('intermediate') * 0.4 + seg('experts') + seg('tourists') * 0.3,
    ];
    this.skiers.setParams({ desiredAgents: desired, skillMix, carShare: eco.carShare });

    const fill = Math.min(1, Math.max(0.15, eco.carGuestsPerHour / Math.max(1, eco.parkingCapacity)));
    this.layoutCars(fill);

    const look = snapshot.look;
    if (look) {
      // Phase 06: precipitation, fog and the snow line follow the day's weather
      this.snowIntensity = look.precip ? look.intensity : 0;
      if (look.precip) this.snowfall.setPrecip(look.precip, look.wind);
      this.snowLineTarget = snowLineFor(look.snow, this.zoneHeights);
      this.autumnTarget = look.autumn;
      this.fogTarget = look.fog;
      this.spray.active = look.machines;
    } else {
      // it snows while natural snow depth is building up
      const trend = eco.snowTarget - snapshot.snowDepth;
      this.snowIntensity = Math.min(1, Math.max(0.12, 0.3 + trend / 10));
    }
    this.snowfall.points.visible = this.snowEffects && this.snowIntensity > 0;
    // groomers stay in the garage while no piste is open (summer)
    this.groomers.group.visible = eco.pisteAvailability > 0 || !look;
    this.levels = { ...u };
  }

  private rebuildGlow(): void {
    const lamps = [...this.glowBase(), ...this.expansion.lamps()];
    this.scene.remove(this.glow.points);
    this.glow.dispose();
    this.glow = new GlowLayer(lamps);
    this.scene.add(this.glow.points);
  }

  private glowBaseCache: THREE.Vector3[] | null = null;
  private glowBase(): THREE.Vector3[] {
    if (!this.glowBaseCache) {
      const arr = this.glow.points.geometry.getAttribute('position').array as Float32Array;
      const n = this.glow.points.geometry.drawRange.count;
      const out: THREE.Vector3[] = [];
      for (let i = 0; i < n; i++) out.push(new THREE.Vector3(arr[i * 3], arr[i * 3 + 1], arr[i * 3 + 2]));
      this.glowBaseCache = out;
    }
    return this.glowBaseCache;
  }

  private carFill = -1;
  private layoutCars(fill: number): void {
    if (this.carSlots.length === 0) return;
    const count = Math.min(this.carSlots.length, 60, Math.round(this.carSlots.length * fill));
    if (count === this.cars.count && this.carFill >= 0) return;
    this.carFill = fill;
    const rand = mulberry32(3);
    const m = new THREE.Matrix4();
    const color = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const slot = this.carSlots[i];
      m.makeRotationY(rand() * 0.08 - 0.04);
      m.setPosition(slot.x + 0.1, slot.y, slot.z);
      this.cars.setMatrixAt(i, m);
      this.cars.setColorAt(i, color.set(CAR_COLORS[Math.floor(rand() * CAR_COLORS.length)]));
    }
    this.cars.count = count;
    this.cars.instanceMatrix.needsUpdate = true;
    if (this.cars.instanceColor) this.cars.instanceColor.needsUpdate = true;
    this.cars.computeBoundingSphere();
  }

  private replaceDynamic(key: string, obj: THREE.Object3D | null): void {
    const old = this.dynamic[key];
    if (old) {
      this.scene.remove(old);
      disposeObject(old);
    }
    this.dynamic[key] = obj;
    if (obj) {
      obj.name = obj.name || key;
      this.scene.add(obj);
    }
  }

  /** Expanding golden ring at the upgraded object – purchase feedback. */
  playPurchaseEffect(id: UpgradeId): void {
    const p = facilityAnchor(UPGRADE_FACILITY[id]);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1, 0.08, 6, 40),
      new THREE.MeshBasicMaterial({ color: '#f3cf7a', transparent: true, opacity: 1, toneMapped: false }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(p.x, this.hf.heightAt(p.x, p.y) + 0.6, p.y);
    this.scene.add(ring);
    this.fxRings.push({ mesh: ring, age: 0 });
  }

  // ---------------------------------------------------------- atmosphere

  /** Moves snow line, autumn tint and weather fog smoothly towards the snapshot. */
  private updateSeason(dt: number): void {
    const u = seasonUniforms;
    const line = u.uSnowLine.value;
    // a jump (first frame, preference change) snaps; daily changes glide
    u.uSnowLine.value = Math.abs(this.snowLineTarget - line) > 150 ? this.snowLineTarget : line + (this.snowLineTarget - line) * Math.min(1, dt * 0.8);
    u.uAutumn.value += (this.autumnTarget - u.uAutumn.value) * Math.min(1, dt * 0.8);
    this.fogLevel += (this.fogTarget - this.fogLevel) * Math.min(1, dt * 0.6);
    const f = this.fogLevel;
    this.fog.near = 260 * (1 - f) * (1 - f);
    this.fog.far = 1350 * (1 - f * 0.9);
  }

  private updateAtmosphere(): void {
    this.hour = currentHour(this.dayNight);
    const atm = atmosphereAt(this.hour, this.atmosphere);
    lightDirection(this.hour, this.lightDir);
    this.sky.uniforms.top.value.copy(atm.skyTop);
    this.sky.uniforms.horizon.value.copy(atm.skyHorizon);
    this.sky.uniforms.sunDir.value.copy(this.lightDir);
    this.sky.uniforms.sunColor.value.copy(atm.sun);
    this.sky.uniforms.sunStrength.value = 1 - atm.night;
    this.fog.color.copy(atm.fog);
    // Phase 06: grey skies and softer sun on fog, rain and storm days
    const grey = this.fogLevel * 0.75;
    if (grey > 0.01) {
      this.sky.uniforms.top.value.lerp(STORM_SKY, grey);
      this.sky.uniforms.horizon.value.lerp(STORM_SKY, grey);
      this.fog.color.lerp(STORM_SKY, grey);
      this.sky.uniforms.sunStrength.value *= 1 - grey;
    }
    this.hemi.color.copy(atm.hemiSky);
    this.hemi.groundColor.copy(atm.hemiGround);
    this.hemi.intensity = atm.hemiIntensity;
    this.sun.color.copy(atm.sun);
    this.sun.intensity = atm.sunIntensity * (1 - this.fogLevel * 0.55);
    this.renderer.toneMappingExposure = atm.exposure;
    this.stars.setVisibility(atm.stars);
    setNightLevel(atm.night);
    this.glow.setNight(atm.night);
    this.beginner.setNight(atm.night);
    this.expansion.setNight(atm.night);

    // the shadow frustum follows the camera target (snapped to avoid shimmering)
    const t = this.rig.controls.target;
    const dist = this.camera.position.distanceTo(t);
    const extent = THREE.MathUtils.clamp(dist * 0.75, 55, 150);
    const snap = (v: number) => Math.round(v / 4) * 4;
    const focus = new THREE.Vector3(snap(t.x), 0, snap(t.z));
    focus.y = this.hf.heightAt(focus.x, focus.z);
    this.sun.target.position.copy(focus);
    this.sun.position.copy(focus).addScaledVector(this.lightDir, 220);
    if (this.preset.shadows) {
      const cam = this.sun.shadow.camera;
      if (cam.right !== extent) {
        cam.left = -extent;
        cam.right = extent;
        cam.top = extent;
        cam.bottom = -extent;
        cam.updateProjectionMatrix();
      }
    }
  }

  // ---------------------------------------------------------------- loop

  private loop = (timeMs: number) => {
    if (this.disposed) return;
    const time = timeMs / 1000;
    let dt = this.lastTime ? time - this.lastTime : 0.016;
    this.lastTime = time;
    if (this.batterySaver) {
      this.accumulator += dt;
      if (this.accumulator < 1 / 31) return;
      dt = this.accumulator;
      this.accumulator = 0;
    }
    // Camera flights follow wall-clock time (capped), so they also finish
    // promptly on slow devices; the simulation-like animations use the clamped dt.
    const camDt = Math.min(0.5, Math.max(0, dt));
    dt = Math.min(0.1, Math.max(0, dt));
    this.elapsed += dt;
    this.frame++;

    if (this.inset !== this.insetTarget) {
      const diff = this.insetTarget - this.inset;
      this.inset = Math.abs(diff) < 0.5 ? this.insetTarget : this.inset + diff * Math.min(1, camDt * 7);
      this.applyViewOffset();
    }
    this.rig.update(camDt);
    if (this.frame % 3 === 0 || this.rig.flying) this.updateAtmosphere();
    this.updateSeason(dt);
    this.skiers.update(dt, this.elapsed);
    this.expansion.update(dt);
    this.groomers.update(dt, this.atmosphere.night);
    this.staff.update(dt, this.elapsed);
    this.cannons?.update(dt);
    this.spray.update(dt);
    this.traffic.update(dt);
    if (this.snowEffects) {
      // the flakes fall in a box just in front of the camera, so they are visible from every distance
      this.camera.getWorldDirection(this.flakeDir);
      const ahead = Math.min(38, this.camera.position.distanceTo(this.rig.controls.target) * 0.5);
      this.snowfall.points.position.copy(this.camera.position).addScaledVector(this.flakeDir, ahead);
      this.snowfall.points.position.y -= 34;
      this.snowfall.update(dt, this.elapsed, this.snowIntensity);
    }
    for (let i = 0; i < this.banners.length; i++) {
      this.banners[i].rotation.y = Math.sin(this.elapsed * 2.2 + i * 0.9) * 0.35;
    }
    if (this.highlight.visible) {
      const pulse = 1 + Math.sin(this.elapsed * 4) * 0.06;
      (this.highlight.material as THREE.MeshBasicMaterial).opacity = 0.65 + Math.sin(this.elapsed * 4) * 0.3;
      this.highlight.rotation.z = this.elapsed * 0.4;
      this.highlight.scale.x = this.highlight.scale.y = (this.highlight.scale.z || 1) * pulse;
    }
    for (let i = this.fxRings.length - 1; i >= 0; i--) {
      const fx = this.fxRings[i];
      fx.age += dt;
      const s = 1 + fx.age * 9;
      fx.mesh.scale.set(s, s, s);
      (fx.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - fx.age / 1.3);
      if (fx.age > 1.3) {
        this.scene.remove(fx.mesh);
        fx.mesh.geometry.dispose();
        (fx.mesh.material as THREE.Material).dispose();
        this.fxRings.splice(i, 1);
      }
    }

    // FPS bookkeeping runs before the draw: a resolution step resizes the
    // drawing buffer (which clears it), so the frame must be rendered after it
    // or the canvas would stay empty until the next frame (visible flicker).
    this.fpsFrames++;
    this.fpsTime += dt;
    if (this.fpsTime >= 1) {
      this.lastFps = Math.round(this.fpsFrames / this.fpsTime);
      this.options.onFps?.(this.lastFps);
      this.adaptResolution(this.lastFps, this.fpsTime);
      this.fpsFrames = 0;
      this.fpsTime = 0;
    }

    this.renderer.render(this.scene, this.camera);
  };

  /**
   * Dynamic resolution: if the device cannot hold ~24 fps the render
   * resolution drops in steps (down to 60 %), and recovers when there is
   * headroom. Keeps phones responsive without a manual quality change.
   */
  private adaptResolution(fps: number, window: number): void {
    if (document.visibilityState !== 'visible') return;
    this.scaleTimer += window;
    const cap = this.batterySaver ? 30 : 60;
    if (fps < cap * 0.4 && this.renderScale > 0.6 && this.scaleTimer > 2) {
      this.renderScale = Math.max(0.6, this.renderScale - 0.1);
      this.scaleTimer = 0;
      this.applyPixelRatio();
    } else if (fps > cap * 0.85 && this.renderScale < 1 && this.scaleTimer > 8) {
      this.renderScale = Math.min(1, this.renderScale + 0.1);
      this.scaleTimer = 0;
      this.applyPixelRatio();
    }
  }

  /** Debug info for automated tests and the diagnostics panel. */
  debugInfo() {
    const info = this.renderer.info;
    return {
      frames: this.frame,
      fps: this.lastFps,
      skiers: this.skiers.count,
      queue: this.skiers.queueLength,
      bars: this.tbar.rope.count,
      chairs: this.expansion.rigs.get('chairlift')?.rope.count ?? 0,
      carriers: Object.fromEntries([...this.expansion.rigs].map(([k, r]) => [k, r.rope.count])),
      riders: this.skiers.ridersByLift(),
      chairRiders: this.skiers.ridingChair,
      groomers: this.groomers.count,
      staff: this.staff.count,
      snapshot: this.snapshot !== null,
      viewInset: Math.round(this.inset),
      hour: Math.round(this.hour * 100) / 100,
      night: Math.round(this.atmosphere.night * 100) / 100,
      drawCalls: info.render.calls,
      triangles: info.render.triangles,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      pixelRatio: Math.round(this.renderer.getPixelRatio() * 100) / 100,
      renderScale: this.renderScale,
      selected: this.selected,
      camera: { ...this.rig.info(), flying: this.rig.flying },
      bluePiste: this.expansion.pistes.has('blue'),
      chairlift: this.expansion.rigs.has('chairlift'),
      expansion: this.expansion.info(),
      snowmobiles: this.expansion.snowmobiles.count,
    };
  }

  /** Visible draw objects per top-level scene node (performance analysis). */
  drawBreakdown(depth = 1): Record<string, number> {
    const out: Record<string, number> = {};
    const count = (node: THREE.Object3D) => {
      let n = 0;
      node.traverseVisible((o) => {
        if ((o as THREE.Mesh).isMesh || (o as THREE.Points).isPoints || (o as THREE.Line).isLine) n++;
      });
      return n;
    };
    const walk = (node: THREE.Object3D, prefix: string, level: number) => {
      node.children.forEach((child, i) => {
        if (!child.visible) return;
        const key = prefix + (child.name || `${child.type}#${i}`);
        if (level < depth && child.children.length > 0) walk(child, `${key}/`, level + 1);
        else {
          const n = count(child);
          if (n > 0) out[key] = (out[key] ?? 0) + n;
        }
      });
    };
    walk(this.scene, '', 1);
    return out;
  }

  dispose(): void {
    this.disposed = true;
    this.renderer.setAnimationLoop(null);
    this.resizeObserver.disconnect();
    this.rig.dispose();
    const el = this.renderer.domElement;
    el.removeEventListener('webglcontextlost', this.onContextLost);
    el.removeEventListener('pointerdown', this.onPointerDown);
    el.removeEventListener('pointerup', this.onPointerUp);
    el.removeEventListener('pointercancel', this.onPointerCancel);
    el.removeEventListener('contextmenu', this.onContextMenu);
    this.skiers.dispose();
    this.staff.dispose();
    this.snowfall.dispose();
    this.spray.dispose();
    this.glow.dispose();
    this.stars.dispose();
    this.beginner.dispose();
    this.expansion.dispose();
    this.tbar.dispose();
    this.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      mesh.geometry?.dispose();
      const m = mesh.material as THREE.Material | undefined;
      if (m && !Array.isArray(m) && (m.userData.owned || m.userData.sign || m instanceof THREE.ShaderMaterial)) m.dispose();
    });
    this.pickables.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    disposeMaterialCache();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
