import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { Economy, UpgradeId, UpgradeLevels } from '../game/types';
import type { GraphicsQuality } from '../app/settings';
import { HeightField } from './heightfield';
import { LiftSystem } from './lift';
import { disposeMaterialCache } from './materials';
import { disposeObject } from './parts';
import { Piste } from './piste';
import { QUALITY_PRESETS, type QualityPreset } from './quality';
import { buildDistantPeaks, buildForest, buildSky, FOG_COLOR } from './scenery';
import { SkierSystem } from './skiers';
import {
  buildCars,
  buildKiosk,
  buildLiftStations,
  buildMarketing,
  buildParking,
  buildTalstation,
  buildTicketOffice,
} from './structures';
import { buildSnowCannons, GroomerFleet } from './vehicles';
import { CannonSpray, Snowfall } from './effects';
import { LIFT_BOTTOM, SPOTS } from './layout';
import { mulberry32 } from './noise';

export interface RendererOptions {
  quality: GraphicsQuality;
  snowEffects: boolean;
  batterySaver: boolean;
  onFailure: (message: string) => void;
  onFps?: (fps: number) => void;
}

export interface WorldSnapshot {
  upgrades: UpgradeLevels;
  economy: Economy;
  snowDepth: number;
}

const CAMERA_TARGET = new THREE.Vector3(0, 15, -9);
const CAMERA_DIR = new THREE.Vector3(0.4, 0.24, 0.86).normalize();
const CAR_COLORS = ['#c8352e', '#e8e8ea', '#1d2f4f', '#4c5a6b', '#2f6fd6', '#111418', '#9aa5b1', '#d6ae5b'];

/** Checks for WebGL support without keeping a context alive. */
export function isWebGLAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
    if (!gl) return false;
    (gl as WebGLRenderingContext).getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

/**
 * Owns the Three.js scene. Reads snapshots of the simulation, never mutates
 * game state. All game logic lives in src/game.
 */
export class GameRenderer {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private preset: QualityPreset;
  private hf: HeightField;
  private piste: Piste;
  private lift: LiftSystem;
  private skiers: SkierSystem;
  private groomers: GroomerFleet;
  private snowfall: Snowfall;
  private spray: CannonSpray;
  private sun: THREE.DirectionalLight;
  private dynamic: Record<string, THREE.Object3D | null> = { ticket: null, kiosk: null, marketing: null, parking: null, cannons: null };
  private banners: THREE.Mesh[] = [];
  private cars: THREE.InstancedMesh;
  private carSlots: THREE.Vector3[] = [];
  private levels: Partial<UpgradeLevels> = {};
  private snapshot: WorldSnapshot | null = null;
  private frame = 0;
  private lastTime = 0;
  private elapsed = 0;
  private accumulator = 0;
  private fpsFrames = 0;
  private fpsTime = 0;
  private resizeObserver: ResizeObserver;
  private disposed = false;
  private fxRings: { mesh: THREE.Mesh; age: number }[] = [];
  private snowEffects: boolean;
  private batterySaver: boolean;
  private snowIntensity = 0.4;
  private agentScale = 14;

  constructor(private container: HTMLElement, private options: RendererOptions) {
    this.preset = QUALITY_PRESETS[options.quality];
    this.snowEffects = options.snowEffects;
    this.batterySaver = options.batterySaver;

    this.renderer = new THREE.WebGLRenderer({
      antialias: this.preset.antialias,
      powerPreference: 'high-performance',
      failIfMajorPerformanceCaveat: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.preset.maxPixelRatio));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = this.preset.shadows;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.domElement.className = 'world-canvas';
    this.renderer.domElement.setAttribute('aria-label', 'Skigebiet in 3D');
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);

    this.camera = new THREE.PerspectiveCamera(38, 1, 0.5, 1400);
    this.scene.fog = new THREE.Fog(FOG_COLOR, 140, 460);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 35;
    this.controls.maxDistance = 190;
    this.controls.minPolarAngle = 0.35;
    this.controls.maxPolarAngle = 1.32;
    this.controls.screenSpacePanning = false;
    this.controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    this.controls.addEventListener('change', this.clampTarget);

    // lights
    const hemi = new THREE.HemisphereLight('#cfe3ff', '#5d6b7c', 1.25);
    this.scene.add(hemi);
    this.sun = new THREE.DirectionalLight('#fff0da', 2.6);
    this.sun.position.set(-55, 80, 55);
    this.sun.target.position.set(0, 0, 0);
    this.sun.castShadow = this.preset.shadows;
    if (this.preset.shadows) {
      const cam = this.sun.shadow.camera;
      cam.left = -70;
      cam.right = 70;
      cam.top = 70;
      cam.bottom = -70;
      cam.near = 10;
      cam.far = 260;
      this.sun.shadow.mapSize.set(this.preset.shadowMapSize, this.preset.shadowMapSize);
      this.sun.shadow.bias = -0.0008;
      this.sun.shadow.normalBias = 0.04;
    }
    this.scene.add(this.sun, this.sun.target);

    // world
    this.hf = new HeightField(this.preset.terrainSegments);
    const terrain = new THREE.Mesh(
      this.hf.buildGeometry(),
      new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.92 }),
    );
    terrain.receiveShadow = true;
    terrain.castShadow = this.preset.shadows;
    this.scene.add(terrain);
    this.scene.add(buildSky());
    this.scene.add(buildDistantPeaks(this.preset.distantPeaks));
    this.scene.add(buildForest(this.hf, this.preset.trees));

    this.piste = new Piste(this.hf);
    this.scene.add(this.piste.group);
    this.lift = new LiftSystem(this.hf);
    this.scene.add(this.lift.group);
    this.scene.add(buildLiftStations(this.hf));
    this.scene.add(buildTalstation(this.hf));

    this.skiers = new SkierSystem(this.hf, this.lift, this.piste, this.preset.maxSkiers);
    this.scene.add(this.skiers.group);
    this.groomers = new GroomerFleet(this.hf, this.piste);
    this.scene.add(this.groomers.group);

    this.cars = buildCars(60);
    this.scene.add(this.cars);

    this.snowfall = new Snowfall(this.preset.snowflakes);
    this.scene.add(this.snowfall.points);
    this.spray = new CannonSpray(this.preset.sprayParticles);
    this.scene.add(this.spray.points);

    this.resetCamera();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
    this.renderer.setAnimationLoop(this.loop);
  }

  private onContextLost = (event: Event) => {
    event.preventDefault();
    this.options.onFailure('Die 3D-Grafik wurde vom Gerät zurückgesetzt (WebGL-Kontext verloren).');
  };

  private clampTarget = () => {
    const t = this.controls.target;
    t.x = Math.min(40, Math.max(-40, t.x));
    t.z = Math.min(35, Math.max(-35, t.z));
    t.y = Math.min(20, Math.max(0, t.y));
  };

  resetCamera(): void {
    const aspect = this.container.clientWidth / Math.max(1, this.container.clientHeight);
    // keep ~76 world units of width in view, but never zoom in closer than the landscape framing
    const halfH = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const halfW = halfH * aspect;
    const distance = Math.min(178, Math.max(122, 38 / halfW));
    this.controls.target.copy(CAMERA_TARGET);
    this.camera.position.copy(CAMERA_TARGET).addScaledVector(CAMERA_DIR, distance);
    this.controls.update();
  }

  private resize(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  setEffects(opts: { snowEffects: boolean; batterySaver: boolean }): void {
    this.snowEffects = opts.snowEffects;
    this.batterySaver = opts.batterySaver;
    this.snowfall.points.visible = opts.snowEffects;
  }

  /** Apply the latest simulation snapshot. Cheap unless levels changed. */
  sync(snapshot: WorldSnapshot): void {
    this.snapshot = snapshot;
    const u = snapshot.upgrades;
    const changed = (id: UpgradeId) => this.levels[id] !== u[id];

    if (changed('ticket_office')) this.replaceDynamic('ticket', buildTicketOffice(this.hf, u.ticket_office));
    if (changed('kiosk')) this.replaceDynamic('kiosk', buildKiosk(this.hf, u.kiosk));
    if (changed('marketing')) {
      const { group, banners } = buildMarketing(this.hf, u.marketing);
      this.banners = banners;
      this.replaceDynamic('marketing', group);
    }
    if (changed('parking')) {
      const { group, slots } = buildParking(this.hf, u.parking);
      this.carSlots = slots;
      this.replaceDynamic('parking', group);
      this.layoutCars(-1);
    }
    if (changed('snowmaking')) {
      const { group, nozzles } = buildSnowCannons(this.hf, this.piste, u.snowmaking);
      this.spray.setNozzles(nozzles);
      this.replaceDynamic('cannons', group);
    }
    if (changed('piste_grooming')) {
      this.groomers.setLevel(u.piste_grooming);
      this.piste.setGrooming(u.piste_grooming);
    }

    const eco = snapshot.economy;
    this.agentScale = Math.max(14, eco.demand / this.preset.maxSkiers);
    const desired = eco.demand / this.agentScale;
    const cycle = this.lift.up.length / this.lift.speed + this.piste.center.length / 3.4 + 9;
    const boardingRate = eco.liftCapacity / this.agentScale / cycle;
    const prevBars = this.lift.barCount;
    this.lift.configure(u.lift_capacity, boardingRate);
    if (prevBars !== this.lift.barCount) this.skiers.onLiftReconfigured();
    this.skiers.setParams({ desiredAgents: desired });

    const fill = Math.min(1, Math.max(0.15, eco.visitorsPerHour / Math.max(1, eco.parkingCapacity)));
    this.layoutCars(fill);

    // it snows while natural snow depth is building up
    const trend = eco.snowTarget - snapshot.snowDepth;
    this.snowIntensity = Math.min(1, Math.max(0.12, 0.3 + trend / 10));

    this.levels = { ...u };
  }

  private carFill = -1;
  private layoutCars(fill: number): void {
    const target = fill < 0 ? this.carFill : fill;
    if (target < 0 || this.carSlots.length === 0) return;
    const count = Math.min(this.carSlots.length, 60, Math.round(this.carSlots.length * target));
    if (count === this.cars.count && fill >= 0) return;
    this.carFill = target;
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

  private replaceDynamic(key: string, obj: THREE.Object3D): void {
    const old = this.dynamic[key];
    if (old) {
      this.scene.remove(old);
      disposeObject(old);
    }
    this.dynamic[key] = obj;
    this.scene.add(obj);
  }

  /** Expanding golden ring at the upgraded object – purchase feedback. */
  playPurchaseEffect(id: UpgradeId): void {
    const spots: Record<UpgradeId, THREE.Vector2> = {
      lift_capacity: LIFT_BOTTOM,
      piste_grooming: new THREE.Vector2(-7, 2),
      snowmaking: new THREE.Vector2(-8, -6),
      ticket_office: SPOTS.ticket,
      kiosk: SPOTS.kiosk,
      marketing: new THREE.Vector2(SPOTS.flags.x + 5, SPOTS.flags.y),
      parking: SPOTS.parking,
    };
    const p = spots[id];
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1, 0.08, 6, 40),
      new THREE.MeshBasicMaterial({ color: '#f3cf7a', transparent: true, opacity: 1, toneMapped: false }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(p.x, this.hf.heightAt(p.x, p.y) + 0.6, p.y);
    this.scene.add(ring);
    this.fxRings.push({ mesh: ring, age: 0 });
  }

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
    dt = Math.min(0.1, Math.max(0, dt));
    this.elapsed += dt;
    this.frame++;

    this.controls.update();
    this.skiers.update(dt, this.elapsed);
    this.groomers.update(dt);
    this.spray.update(dt);
    if (this.snowEffects) {
      this.snowfall.points.position.set(this.controls.target.x, 0, this.controls.target.z);
      this.snowfall.update(dt, this.elapsed, this.snowIntensity);
    }
    for (let i = 0; i < this.banners.length; i++) {
      this.banners[i].rotation.y = Math.sin(this.elapsed * 2.2 + i * 0.9) * 0.35;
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

    this.renderer.render(this.scene, this.camera);

    this.fpsFrames++;
    this.fpsTime += dt;
    if (this.fpsTime >= 1) {
      this.options.onFps?.(Math.round(this.fpsFrames / this.fpsTime));
      this.fpsFrames = 0;
      this.fpsTime = 0;
    }
  };

  /** Debug info for automated tests. */
  debugInfo(): { frames: number; skiers: number; queue: number; bars: number; snapshot: boolean } {
    return { frames: this.frame, skiers: this.skiers.count, queue: this.skiers.queueLength, bars: this.lift.barCount, snapshot: this.snapshot !== null };
  }

  dispose(): void {
    this.disposed = true;
    this.renderer.setAnimationLoop(null);
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
    this.skiers.dispose();
    this.snowfall.dispose();
    this.spray.dispose();
    this.piste.dispose();
    this.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      mesh.geometry?.dispose();
    });
    disposeMaterialCache();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
