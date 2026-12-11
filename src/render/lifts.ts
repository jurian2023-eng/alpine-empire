import * as THREE from 'three';
import type { HeightField } from './heightfield';
import { CHAIRLIFT, EXPRESS_LIFT, GONDOLA, LARCH_LIFT, TBAR, type LiftLayout, type LiftLayoutId } from './layout';
import { mat, PALETTE } from './materials';
import { mergeStatic } from './merge';
import { box, cylinder, glassMaterial, lampMaterial, signBoard, snowyRoof, windowPane } from './parts';
import { RopeLoop, type Carrier } from './ropeway';

/**
 * Lift rendering. Both lift types share RopeLoop; riders reference their
 * carrier object so they can never drift apart from the bar/chair (this was
 * the Phase 01 bug after a lift upgrade changed the bar count).
 */
export interface LiftRig {
  readonly id: LiftLayoutId;
  readonly rope: RopeLoop;
  readonly seats: number;
  /** How riders are shown: standing (T-bar), seated (chairs) or hidden inside cabins. */
  readonly riderPose: 'standing' | 'seated' | 'hidden';
  readonly group: THREE.Group;
  /** Ground point where the queue starts and the direction it grows. */
  readonly queueBase: THREE.Vector3;
  readonly queueDir: THREE.Vector2;
  /** Direction in which the queue snakes sideways. */
  readonly rowDir: THREE.Vector3;
  /** Ground point where riders step off at the top. */
  readonly exitPoint: THREE.Vector3;
  configure(level: number, boardingRate: number): void;
  update(dt: number): Carrier[];
  /** World position of a seated/pulled rider; returns yaw. */
  riderTransform(carrier: Carrier, seat: number, out: THREE.Vector3): number;
  dispose(): void;
}

function liftFrame(layout: LiftLayout) {
  const b = new THREE.Vector3(layout.bottom.x, 0, layout.bottom.y);
  const t = new THREE.Vector3(layout.top.x, 0, layout.top.y);
  const dir = new THREE.Vector3().subVectors(t, b).setY(0).normalize();
  const perp = new THREE.Vector3(-dir.z, 0, dir.x);
  return { b, t, dir, perp, yaw: Math.atan2(dir.x, dir.z) };
}

function cableMesh(points: THREE.Vector3[], radius: number): THREE.Group {
  const g = new THREE.Group();
  const material = mat('#2b3138');
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, a.distanceTo(b), 4), material);
    mesh.position.copy(a).add(b).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(up, new THREE.Vector3().subVectors(b, a).normalize());
    g.add(mesh);
  }
  return g;
}

function stationLamp(h: number): THREE.Group {
  const g = new THREE.Group();
  g.add(box(0.12, h, 0.12, PALETTE.steelDark, 0, h / 2, 0));
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.18, 0.3), lampMaterial());
  head.position.set(0, h, 0.15);
  g.add(head);
  return g;
}

// ---------------------------------------------------------------- T-bar

const TBAR_CABLE = 4.3;
const TBAR_SIDE = 0.75;

function bullWheelStation(height: number, stripe: string): THREE.Group {
  const g = new THREE.Group();
  g.add(box(2.6, 0.5, 3.4, PALETTE.stoneDark, 0, 0.25, 0));
  g.add(box(0.6, height, 0.6, PALETTE.steelDark, 0, height / 2, -0.9));
  g.add(box(0.4, 0.4, 2.0, PALETTE.steel, 0, height, -0.2));
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.09, 6, 18), mat(PALETTE.steelDark, { metalness: 0.4, roughness: 0.5 }));
  wheel.rotation.x = Math.PI / 2;
  wheel.position.set(0, height - 0.05, 0.4);
  g.add(wheel);
  const cabin = new THREE.Group();
  cabin.add(box(2.0, 2.0, 1.8, PALETTE.wood, 0, 1.0, 0));
  const w = windowPane(1.3, 0.7);
  w.position.set(0, 1.35, 0.92);
  cabin.add(w);
  const roof = snowyRoof(2.5, 2.4, 0.9);
  roof.position.y = 2.0;
  cabin.add(roof);
  cabin.position.set(2.2, 0, 0.6);
  g.add(cabin);
  g.add(box(2.64, 0.16, 3.44, stripe, 0, 0.55, 0));
  const lamp = stationLamp(3.2);
  lamp.position.set(-1.6, 0, 1.2);
  g.add(lamp);
  return g;
}

export class TBarLift implements LiftRig {
  readonly id = 'tbar' as const;
  readonly rope: RopeLoop;
  readonly seats = 2;
  readonly riderPose = 'standing' as const;
  readonly group = new THREE.Group();
  readonly queueBase: THREE.Vector3;
  readonly queueDir = new THREE.Vector2(0.15, 1).normalize();
  readonly rowDir: THREE.Vector3;
  readonly exitPoint: THREE.Vector3;
  private poles: THREE.InstancedMesh;
  private bars: THREE.InstancedMesh;
  private readonly maxBars = 96;
  private perp: THREE.Vector3;
  private tmp = new THREE.Vector3();
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private s = new THREE.Vector3();

  constructor(private hf: HeightField) {
    const { b, t, perp, yaw } = liftFrame(TBAR);
    this.perp = perp;
    this.rowDir = perp.clone();
    const ground = (p: THREE.Vector3) => hf.heightAt(p.x, p.z);
    const anchors: THREE.Vector3[] = [new THREE.Vector3(b.x, ground(b) + 3.95, b.z)];
    const statics = new THREE.Group();
    for (const f of [0.13, 0.3, 0.47, 0.64, 0.81]) {
      const p = new THREE.Vector3().lerpVectors(b, t, f);
      const gy = ground(p);
      p.y = gy + TBAR_CABLE;
      anchors.push(p);
      const tower = new THREE.Group();
      const h = p.y - gy + 0.25;
      tower.add(box(0.32, h, 0.32, PALETTE.steel, 0, h / 2, 0, { metalness: 0.3, roughness: 0.6 }));
      tower.add(box(TBAR_SIDE * 2 + 0.6, 0.2, 0.26, PALETTE.steelDark, 0, h, 0));
      tower.add(box(0.7, 0.18, 0.7, PALETTE.stoneDark, 0, 0.09, 0));
      tower.position.set(p.x, gy, p.z);
      tower.rotation.y = yaw + Math.PI / 2;
      statics.add(tower);
    }
    anchors.push(new THREE.Vector3(t.x, ground(t) + 3.95, t.z));
    const side = (sign: number) => anchors.map((a) => a.clone().addScaledVector(perp, sign * TBAR_SIDE));
    const upPts = side(1);
    const downPts = side(-1).reverse();
    this.rope = new RopeLoop(upPts, downPts, TBAR_SIDE);
    statics.add(cableMesh(upPts, 0.035), cableMesh(downPts, 0.035));

    const valley = bullWheelStation(4.0, PALETTE.gold);
    valley.position.set(b.x, ground(b) - 0.1, b.z);
    valley.rotation.y = yaw + Math.PI;
    statics.add(valley);
    const mountain = bullWheelStation(4.0, PALETTE.ice);
    mountain.position.set(t.x, ground(t) - 0.1, t.z);
    mountain.rotation.y = yaw;
    statics.add(mountain);
    this.group.add(mergeStatic(statics));

    const poleGeo = new THREE.CylinderGeometry(0.04, 0.04, 1, 4);
    poleGeo.translate(0, -0.5, 0);
    this.poles = new THREE.InstancedMesh(poleGeo, mat(PALETTE.steelDark), this.maxBars);
    this.bars = new THREE.InstancedMesh(new THREE.BoxGeometry(0.9, 0.08, 0.08), mat(PALETTE.gold, { metalness: 0.3, roughness: 0.5 }), this.maxBars);
    this.poles.castShadow = true;
    this.bars.castShadow = true;
    this.poles.frustumCulled = false;
    this.bars.frustumCulled = false;
    this.group.add(this.poles, this.bars);

    this.queueBase = new THREE.Vector3(b.x, 0, b.z).addScaledVector(perp, TBAR_SIDE);
    this.exitPoint = new THREE.Vector3(t.x, 0, t.z).addScaledVector(perp, TBAR_SIDE + 1.6).addScaledVector(new THREE.Vector3().subVectors(b, t).normalize(), 1.5);
    this.configure(0, 0.6);
  }

  configure(level: number, boardingRate: number): void {
    this.rope.speed = 1.45 + 0.12 * level;
    const spacing = (this.seats * this.rope.speed) / Math.max(0.05, boardingRate);
    const count = Math.min(this.maxBars, Math.max(10, Math.round(this.rope.loopLength / spacing)));
    this.rope.setTargetCount(count);
  }

  riderTransform(carrier: Carrier, seat: number, out: THREE.Vector3): number {
    const yaw = this.rope.positionAt(carrier.s, out);
    out.addScaledVector(this.perp, seat === 0 ? -0.22 : 0.22);
    out.y = this.hf.heightAt(out.x, out.z);
    return yaw;
  }

  update(dt: number): Carrier[] {
    const crossed = this.rope.update(dt);
    const carriers = this.rope.carriers;
    for (let i = 0; i < carriers.length; i++) {
      const c = carriers[i];
      const yaw = this.rope.positionAt(c.s, this.tmp);
      const cableY = this.tmp.y;
      const ground = this.hf.heightAt(this.tmp.x, this.tmp.z);
      const pulling = c.riders > 0 && this.rope.isUphill(c.s);
      const length = pulling ? Math.max(0.6, cableY - ground - 0.95) : 1.15;
      this.q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, yaw + Math.PI / 2);
      this.s.set(1, length, 1);
      this.m.compose(this.tmp, this.q, this.s);
      this.poles.setMatrixAt(i, this.m);
      this.tmp.y = cableY - length;
      this.s.set(pulling ? 1 : 0.6, 1, 1);
      this.m.compose(this.tmp, this.q, this.s);
      this.bars.setMatrixAt(i, this.m);
    }
    this.poles.count = carriers.length;
    this.bars.count = carriers.length;
    this.poles.instanceMatrix.needsUpdate = true;
    this.bars.instanceMatrix.needsUpdate = true;
    return crossed;
  }

  dispose(): void {
    this.poles.geometry.dispose();
    this.bars.geometry.dispose();
  }
}

// ------------------------------------------------------------- chairlift

const CHAIR_SIDE = 1.9;
const STATION_CABLE = 3.4;
const HANGER = 2.35;

/** Detachable-style station: concrete platform, bull wheel under a steel canopy. */
function chairStation(kind: 'valley' | 'mountain', side = CHAIR_SIDE, accent: string = PALETTE.navy): THREE.Group {
  const g = new THREE.Group();
  const len = kind === 'valley' ? 9 : 7.5;
  const k = side / CHAIR_SIDE;
  g.add(box(7.2 * k, 0.6, len, PALETTE.stoneDark, 0, 0.3, 0));
  // canopy columns
  for (const x of [-3.2 * k, 3.2 * k]) for (const z of [-len / 2 + 0.8, len / 2 - 0.8]) g.add(box(0.35, 4.4, 0.35, PALETTE.steelDark, x, 2.5, z));
  // drive housing
  g.add(box(5.0 * k, 1.4, 3.4, accent, 0, 4.4, len / 2 - 2.2));
  g.add(box(5.2 * k, 0.18, 3.6, PALETTE.gold, 0, 3.65, len / 2 - 2.2));
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.6, len + 0.8, 16, 1, false, -Math.PI / 2, Math.PI), mat(PALETTE.steel, { metalness: 0.2, roughness: 0.5 }));
  // barrel canopy along the station (dome up)
  roof.rotation.x = -Math.PI / 2;
  roof.scale.set(0.85 * k, 1, 0.38);
  roof.position.set(0, 4.9, 0);
  g.add(roof);
  const snow = new THREE.Mesh(new THREE.CylinderGeometry(4.65, 4.65, len + 0.6, 16, 1, false, -Math.PI / 2.6, Math.PI / 1.3), mat(PALETTE.snow));
  snow.rotation.x = -Math.PI / 2;
  snow.scale.set(0.86 * k, 1, 0.4);
  snow.position.set(0, 4.95, 0);
  g.add(snow);
  // bull wheel
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(side, 0.14, 6, 28), mat(PALETTE.steelDark, { metalness: 0.4, roughness: 0.5 }));
  wheel.rotation.x = Math.PI / 2;
  wheel.position.set(0, STATION_CABLE, len / 2 - 2.2);
  g.add(wheel);
  // operator cabin with lit windows
  const cabin = new THREE.Group();
  cabin.add(box(2.6, 2.4, 2.2, PALETTE.woodLight, 0, 1.2, 0));
  for (const x of [-0.6, 0.6]) {
    const w = windowPane(0.9, 0.9);
    w.position.set(x, 1.5, 1.12);
    cabin.add(w);
  }
  const cr = snowyRoof(3.1, 2.8, 0.9);
  cr.position.y = 2.4;
  cabin.add(cr);
  cabin.position.set(3.6 * k + 1.8, 0.2, -len / 2 + 1.8);
  g.add(cabin);
  // boarding gates / fences
  if (kind === 'valley') {
    for (let i = 0; i < 4; i++) g.add(box(0.12, 1.0, 1.4, PALETTE.gold, 1.1 + i * 0.5, 1.1, len / 2 - 1.0));
    for (const x of [0.6, 3.4]) g.add(box(0.1, 0.9, 6, PALETTE.steel, x, 0.45, len / 2 + 2.6));
  }
  for (const x of [-3.9 * k, 3.9 * k]) {
    const lamp = stationLamp(5.6);
    lamp.position.set(x, 0.6, -len / 2 + 0.5);
    g.add(lamp);
  }
  return g;
}

function chairGeometries(seats = 4): { frame: THREE.BufferGeometry; seat: THREE.BufferGeometry } {
  const width = 0.5 * seats + 0.1;
  const parts: THREE.BufferGeometry[] = [];
  const hanger = new THREE.CylinderGeometry(0.05, 0.05, HANGER, 5);
  hanger.translate(0, -HANGER / 2, 0);
  parts.push(hanger);
  const grip = new THREE.BoxGeometry(0.25, 0.25, 0.5);
  parts.push(grip);
  const bar = new THREE.BoxGeometry(width, 0.07, 0.07);
  bar.translate(0, -HANGER + 0.05, -0.25);
  parts.push(bar);
  const safety = new THREE.BoxGeometry(width - 0.1, 0.05, 0.05);
  safety.translate(0, -HANGER + 0.65, 0.45);
  parts.push(safety);
  const foot = new THREE.BoxGeometry(width - 0.1, 0.05, 0.25);
  foot.translate(0, -HANGER - 0.55, 0.6);
  parts.push(foot);
  const frame = mergeBoxes(parts);
  const seatParts = [new THREE.BoxGeometry(width, 0.12, 0.6).translate(0, -HANGER, 0.05), new THREE.BoxGeometry(width, 0.7, 0.1).translate(0, -HANGER + 0.38, -0.28)];
  return { frame, seat: mergeBoxes(seatParts) };
}

function mergeBoxes(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  for (const g of geos) {
    const ng = g.index ? g.toNonIndexed() : g;
    positions.push(...(ng.getAttribute('position').array as Float32Array));
    normals.push(...(ng.getAttribute('normal').array as Float32Array));
    if (ng !== g) ng.dispose();
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  return out;
}

/** Parameters that distinguish the aerial ropeways (4-seat, 6-seat, gondola). */
interface RopewaySpec {
  layout: LiftLayout;
  seats: number;
  riderPose: 'seated' | 'hidden';
  /** Half distance between up- and downhill cable. */
  side: number;
  /** Cable height above the tower foot. */
  towerHeight: number;
  /** Cable height in the stations (above the platform). */
  stationCable: number;
  /** Lowest point of a carrier below the cable (for clearance). */
  drop: number;
  name: string;
  /** Rope speed: base + per level (m/s). */
  speed: [number, number];
  minCarriers: number;
  maxCarriers: number;
  /** Bull wheel inset from the station ends (valley, mountain). */
  wheelOffset: [number, number];
  station: (kind: 'valley' | 'mountain') => THREE.Group;
  tower: (h: number) => THREE.Group;
  carrier: () => { geometry: THREE.BufferGeometry; material: THREE.Material }[];
  /** Offset of a rider from the grip (seat index → lateral metres). */
  riderOffset: (seat: number) => number;
  hanger: number;
}

function chairTower(side: number, h: number): THREE.Group {
  const tower = new THREE.Group();
  tower.add(box(0.7, 0.4, 0.7, PALETTE.stoneDark, 0, 0.2, 0));
  tower.add(cylinder(0.26, 0.34, h, PALETTE.steel, 8, { metalness: 0.3, roughness: 0.6 }).translateY(h / 2));
  tower.add(box(side * 2 + 1.2, 0.3, 0.4, PALETTE.steelDark, 0, h + 0.1, 0));
  for (const sgn of [-1, 1]) tower.add(box(0.9, 0.22, 0.3, PALETTE.gold, sgn * side, h - 0.05, 0));
  return tower;
}

/** Lattice-style gondola tower: two legs joined by cross beams, wide head frame. */
function gondolaTower(side: number, h: number): THREE.Group {
  const tower = new THREE.Group();
  tower.add(box(2.4, 0.5, 1.2, PALETTE.stoneDark, 0, 0.25, 0));
  for (const x of [-0.75, 0.75]) {
    const leg = box(0.32, h, 0.32, PALETTE.steel, x * 0.6, h / 2, 0, { metalness: 0.3, roughness: 0.6 });
    leg.rotation.z = x > 0 ? 0.035 : -0.035;
    tower.add(leg);
  }
  for (let y = 2.5; y < h - 1; y += 3) tower.add(box(1.4 - (y / h) * 0.5, 0.16, 0.16, PALETTE.steelDark, 0, y, 0));
  tower.add(box(side * 2 + 1.6, 0.4, 0.6, PALETTE.steelDark, 0, h + 0.15, 0));
  for (const sgn of [-1, 1]) tower.add(box(1.3, 0.28, 0.4, PALETTE.red, sgn * side, h - 0.05, 0));
  return tower;
}

/** Enclosed gondola terminal: concrete base, glass hall, curved roof, bull wheel. */
function gondolaStation(kind: 'valley' | 'mountain', side: number, cable: number): THREE.Group {
  const g = new THREE.Group();
  const len = kind === 'valley' ? 13 : 11;
  const w = side * 2 + 5.2;
  g.add(box(w, 0.8, len, PALETTE.stoneDark, 0, 0.4, 0));
  // back wall (drive side) and side walls with glass bands
  g.add(box(w, 5.2, 0.5, PALETTE.plaster, 0, 3.4, len / 2 - 0.25));
  for (const sx of [-1, 1]) {
    g.add(box(0.4, 1.4, len, PALETTE.plaster, sx * (w / 2 - 0.2), 1.5, 0));
    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.1, 3.0, len - 1.2), glassMaterial());
    glass.position.set(sx * (w / 2 - 0.15), 3.7, 0);
    g.add(glass);
    for (let z = -len / 2 + 0.6; z <= len / 2 - 0.5; z += 2.4) g.add(box(0.35, 4.0, 0.35, PALETTE.steelDark, sx * (w / 2 - 0.2), 4.0, z));
  }
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(w / 2 + 0.6, w / 2 + 0.6, len + 1.2, 18, 1, false, -Math.PI / 2, Math.PI), mat(PALETTE.steel, { metalness: 0.2, roughness: 0.5 }));
  roof.rotation.x = -Math.PI / 2;
  roof.scale.set(1, 1, 0.32);
  roof.position.set(0, 6.0, 0);
  g.add(roof);
  const snow = new THREE.Mesh(new THREE.CylinderGeometry(w / 2 + 0.66, w / 2 + 0.66, len + 1.0, 18, 1, false, -Math.PI / 2.8, Math.PI / 1.4), mat(PALETTE.snow));
  snow.rotation.x = -Math.PI / 2;
  snow.scale.set(1, 1, 0.34);
  snow.position.set(0, 6.05, 0);
  g.add(snow);
  g.add(box(w + 0.2, 0.3, len + 0.2, PALETTE.red, 0, 5.9, 0));
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(side, 0.18, 6, 32), mat(PALETTE.steelDark, { metalness: 0.4, roughness: 0.5 }));
  wheel.rotation.x = Math.PI / 2;
  wheel.position.set(0, cable, len / 2 - 3);
  g.add(wheel);
  // boarding platform edge and lamps
  g.add(box(w - 2, 0.12, 1.2, PALETTE.gold, 0, 0.86, -len / 2 + 2));
  for (const x of [-w / 2 - 0.8, w / 2 + 0.8]) {
    const lamp = stationLamp(6);
    lamp.position.set(x, 0.8, -len / 2 + 0.5);
    g.add(lamp);
  }
  return g;
}

function gondolaCabin(hanger: number): { geometry: THREE.BufferGeometry; material: THREE.Material }[] {
  const frame = mergeBoxes([
    new THREE.CylinderGeometry(0.06, 0.06, hanger, 5).translate(0, -hanger / 2, 0),
    new THREE.BoxGeometry(0.3, 0.3, 0.7),
    new THREE.BoxGeometry(1.0, 0.12, 0.12).translate(0, -hanger + 0.1, 0),
  ]);
  const body = mergeBoxes([
    new THREE.BoxGeometry(1.9, 0.75, 1.9).translate(0, -hanger - 1.85, 0),
    new THREE.BoxGeometry(1.75, 0.28, 1.75).translate(0, -hanger - 0.18, 0),
    new THREE.BoxGeometry(1.95, 0.12, 1.95).translate(0, -hanger - 0.36, 0),
  ]);
  const glass = mergeBoxes([new THREE.BoxGeometry(1.86, 1.08, 1.86).translate(0, -hanger - 0.95, 0)]);
  return [
    { geometry: frame, material: mat(PALETTE.steelDark, { metalness: 0.3, roughness: 0.5 }) },
    { geometry: body, material: mat(PALETTE.red, { roughness: 0.45 }) },
    { geometry: glass, material: glassMaterial() },
  ];
}

/** Detachable 6-seat chair with an orange weather hood (Arvenhorn-Express). */
function expressChair(): { geometry: THREE.BufferGeometry; material: THREE.Material }[] {
  const { frame, seat } = chairGeometries(6);
  const hood = new THREE.CylinderGeometry(0.9, 0.9, 3.0, 10, 1, true, -Math.PI / 2, Math.PI * 0.75);
  hood.rotateZ(Math.PI / 2);
  hood.translate(0, -HANGER + 0.5, 0.1);
  const hoodMat = new THREE.MeshStandardMaterial({ color: '#e8742c', transparent: true, opacity: 0.55, roughness: 0.2, side: THREE.DoubleSide, depthWrite: false });
  hoodMat.userData.owned = true;
  return [
    { geometry: frame, material: mat(PALETTE.steelDark, { metalness: 0.3, roughness: 0.5 }) },
    { geometry: seat, material: mat('#26354a') },
    { geometry: mergeBoxes([hood]), material: hoodMat },
  ];
}

function classicChair(): { geometry: THREE.BufferGeometry; material: THREE.Material }[] {
  const { frame, seat } = chairGeometries(4);
  return [
    { geometry: frame, material: mat(PALETTE.steelDark, { metalness: 0.3, roughness: 0.5 }) },
    { geometry: seat, material: mat(PALETTE.navy) },
  ];
}

const EXPRESS_SIDE = 2.4;
const GONDOLA_SIDE = 2.6;
const GONDOLA_HANGER = 2.9;

export const ROPEWAY_SPECS: Record<'chairlift' | 'larch' | 'express' | 'gondola', RopewaySpec> = {
  chairlift: {
    layout: CHAIRLIFT,
    seats: 4,
    riderPose: 'seated',
    side: CHAIR_SIDE,
    towerHeight: 8.5,
    stationCable: STATION_CABLE,
    drop: HANGER + 0.6,
    name: 'SESSELBAHN SCHWARZGRAT',
    speed: [2.1, 0.12],
    minCarriers: 14,
    maxCarriers: 90,
    wheelOffset: [9 / 2 - 2.2, 7.5 / 2 - 2.2],
    station: (kind) => chairStation(kind),
    tower: (h) => chairTower(CHAIR_SIDE, h),
    carrier: classicChair,
    riderOffset: (seat) => (seat - 1.5) * 0.5,
    hanger: HANGER,
  },
  larch: {
    layout: LARCH_LIFT,
    seats: 4,
    riderPose: 'seated',
    side: CHAIR_SIDE,
    towerHeight: 8.5,
    stationCable: STATION_CABLE,
    drop: HANGER + 0.6,
    name: 'SESSELBAHN LÄRCHENHANG',
    speed: [2.1, 0.12],
    minCarriers: 14,
    maxCarriers: 90,
    wheelOffset: [9 / 2 - 2.2, 7.5 / 2 - 2.2],
    station: (kind) => chairStation(kind, CHAIR_SIDE, PALETTE.green),
    tower: (h) => chairTower(CHAIR_SIDE, h),
    carrier: classicChair,
    riderOffset: (seat) => (seat - 1.5) * 0.5,
    hanger: HANGER,
  },
  express: {
    layout: EXPRESS_LIFT,
    seats: 6,
    riderPose: 'seated',
    side: EXPRESS_SIDE,
    towerHeight: 9.5,
    stationCable: STATION_CABLE,
    drop: HANGER + 0.6,
    name: 'ARVENHORN-EXPRESS',
    speed: [3.2, 0.15],
    minCarriers: 12,
    maxCarriers: 80,
    wheelOffset: [9 / 2 - 2.2, 7.5 / 2 - 2.2],
    station: (kind) => chairStation(kind, EXPRESS_SIDE, '#a8432a'),
    tower: (h) => chairTower(EXPRESS_SIDE, h),
    carrier: expressChair,
    riderOffset: (seat) => (seat - 2.5) * 0.5,
    hanger: HANGER,
  },
  gondola: {
    layout: GONDOLA,
    seats: 8,
    riderPose: 'hidden',
    side: GONDOLA_SIDE,
    towerHeight: 13,
    stationCable: 4.4,
    drop: GONDOLA_HANGER + 2.3,
    name: 'GONDELBAHN GLETSCHERHORN',
    speed: [3.6, 0.15],
    minCarriers: 12,
    maxCarriers: 70,
    wheelOffset: [13 / 2 - 3, 11 / 2 - 3],
    station: (kind) => gondolaStation(kind, GONDOLA_SIDE, 4.4 + 0.8),
    tower: (h) => gondolaTower(GONDOLA_SIDE, h),
    carrier: () => gondolaCabin(GONDOLA_HANGER),
    riderOffset: () => 0,
    hanger: GONDOLA_HANGER,
  },
};

/**
 * Aerial ropeway (chairlifts and gondola): stations, towers, cables and
 * instanced carriers that circulate on a RopeLoop. Riders reference their
 * carrier, so they cannot drift apart from it.
 */
export class RopewayLift implements LiftRig {
  readonly id: LiftLayoutId;
  readonly rope: RopeLoop;
  readonly seats: number;
  readonly riderPose: 'seated' | 'hidden';
  readonly group = new THREE.Group();
  readonly queueBase: THREE.Vector3;
  readonly queueDir: THREE.Vector2;
  readonly rowDir: THREE.Vector3;
  readonly exitPoint: THREE.Vector3;
  /** Lamp heads (night glow). */
  readonly lamps: THREE.Vector3[] = [];
  private meshes: THREE.InstancedMesh[] = [];
  private tmp = new THREE.Vector3();
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private one = new THREE.Vector3(1, 1, 1);
  private sway = 0;

  constructor(hf: HeightField, private spec: RopewaySpec) {
    this.id = spec.layout.id;
    this.seats = spec.seats;
    this.riderPose = spec.riderPose;
    const { b, t, dir, perp, yaw } = liftFrame(spec.layout);
    const ground = (x: number, z: number) => hf.heightAt(x, z);
    const statics = new THREE.Group();
    const platform = spec.riderPose === 'hidden' ? 0.8 : 0.6;

    const anchors: THREE.Vector3[] = [new THREE.Vector3(b.x, ground(b.x, b.z) + platform + spec.stationCable, b.z)];
    const span = b.distanceTo(t);
    const towerCount = Math.max(4, Math.round(span / (spec.riderPose === 'hidden' ? 16 : 11)));
    for (let i = 1; i < towerCount; i++) {
      const p = new THREE.Vector3().lerpVectors(b, t, i / towerCount);
      p.y = ground(p.x, p.z) + spec.towerHeight;
      anchors.push(p);
    }
    anchors.push(new THREE.Vector3(t.x, ground(t.x, t.z) + platform + spec.stationCable, t.z));
    // guarantee clearance under the carriers along every span
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i < anchors.length - 1; i++) {
        const a = anchors[i];
        const c = anchors[i + 1];
        for (let k = 1; k < 10; k++) {
          const p = new THREE.Vector3().lerpVectors(a, c, k / 10);
          const clearance = p.y - spec.drop - ground(p.x, p.z);
          if (clearance < 2.2) {
            const lift = 2.2 - clearance;
            if (i > 0) a.y += lift;
            if (i + 1 < anchors.length - 1) c.y += lift;
          }
        }
      }
    }
    for (const p of anchors.slice(1, -1)) {
      const gy = ground(p.x, p.z);
      const tower = spec.tower(p.y - gy);
      tower.position.set(p.x, gy, p.z);
      tower.rotation.y = yaw + Math.PI / 2;
      statics.add(tower);
    }
    const side = (sign: number) => anchors.map((a) => a.clone().addScaledVector(perp, sign * spec.side));
    const upPts = side(1);
    const downPts = side(-1).reverse();
    this.rope = new RopeLoop(upPts, downPts, spec.side);
    statics.add(cableMesh(upPts, 0.05), cableMesh(downPts, 0.05));

    // the bull wheel sits inside the station: align it with the rope ends
    const bottomWheel = b.clone().addScaledVector(dir, spec.wheelOffset[0]);
    const topWheel = t.clone().addScaledVector(dir, -spec.wheelOffset[1]);
    const valley = spec.station('valley');
    valley.position.set(bottomWheel.x, ground(b.x, b.z), bottomWheel.z);
    valley.rotation.y = yaw + Math.PI;
    statics.add(valley);
    const mountain = spec.station('mountain');
    mountain.position.set(topWheel.x, ground(t.x, t.z), topWheel.z);
    mountain.rotation.y = yaw;
    statics.add(mountain);
    statics.updateMatrixWorld(true);
    const lamp = lampMaterial();
    statics.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh && mesh.material === lamp) this.lamps.push(new THREE.Vector3().setFromMatrixPosition(mesh.matrixWorld));
    });
    this.group.add(mergeStatic(statics));
    const sign = signBoard(spec.name, Math.max(6.2, spec.name.length * 0.27), 0.8);
    const signHeight = spec.riderPose === 'hidden' ? 7.4 : 6.6;
    sign.position.set(b.x, ground(b.x, b.z) + signHeight, b.z).addScaledVector(dir, spec.riderPose === 'hidden' ? -1.2 : -5.3);
    sign.rotation.y = yaw + Math.PI;
    this.group.add(sign);

    for (const part of spec.carrier()) {
      const mesh = new THREE.InstancedMesh(part.geometry, part.material, spec.maxCarriers);
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      mesh.count = 0;
      this.meshes.push(mesh);
      this.group.add(mesh);
    }

    this.queueDir = new THREE.Vector2(-dir.x, -dir.z).normalize();
    this.rowDir = perp.clone();
    const queueBack = spec.riderPose === 'hidden' ? 6.8 : 1.4;
    this.queueBase = new THREE.Vector3(b.x, 0, b.z).addScaledVector(dir, -queueBack).addScaledVector(perp, spec.riderPose === 'hidden' ? 0 : spec.side);
    this.exitPoint = new THREE.Vector3(t.x, 0, t.z).addScaledVector(dir, 1).addScaledVector(perp, spec.side + 5);
    this.configure(1, 0.6);
  }

  configure(level: number, boardingRate: number): void {
    this.rope.speed = this.spec.speed[0] + this.spec.speed[1] * level;
    const spacing = (this.seats * this.rope.speed) / Math.max(0.05, boardingRate);
    const minSpacing = this.riderPose === 'hidden' ? 12 : 6;
    const count = Math.min(this.spec.maxCarriers, Math.max(this.spec.minCarriers, Math.round(this.rope.loopLength / Math.max(minSpacing, spacing))));
    this.rope.setTargetCount(count);
  }

  riderTransform(carrier: Carrier, seat: number, out: THREE.Vector3): number {
    const yaw = this.rope.positionAt(carrier.s, out);
    const lateral = this.spec.riderOffset(seat);
    out.x += Math.cos(yaw) * lateral + Math.sin(yaw) * 0.05;
    out.z += -Math.sin(yaw) * lateral + Math.cos(yaw) * 0.05;
    out.y -= this.spec.hanger - 0.06;
    return yaw;
  }

  update(dt: number): Carrier[] {
    this.sway += dt;
    const crossed = this.rope.update(dt);
    const carriers = this.rope.carriers;
    const e = new THREE.Euler();
    for (let i = 0; i < carriers.length; i++) {
      const c = carriers[i];
      const yaw = this.rope.positionAt(c.s, this.tmp);
      e.set(Math.sin(this.sway * 1.3 + c.id) * 0.03, yaw, 0, 'YXZ');
      this.q.setFromEuler(e);
      this.m.compose(this.tmp, this.q, this.one);
      for (const mesh of this.meshes) mesh.setMatrixAt(i, this.m);
    }
    for (const mesh of this.meshes) {
      mesh.count = carriers.length;
      mesh.instanceMatrix.needsUpdate = true;
    }
    return crossed;
  }

  dispose(): void {
    for (const mesh of this.meshes) mesh.geometry.dispose();
  }
}

/** The original Schwarzgrat chairlift (Phase 02). */
export class ChairLift extends RopewayLift {
  constructor(hf: HeightField) {
    super(hf, ROPEWAY_SPECS.chairlift);
  }
}

/** Construction site shown before a facility is built (tappable, real function). */
export function buildConstructionSite(hf: HeightField, at: THREE.Vector2, line: THREE.Vector2[] | null, label: string, yaw = 0, locked = false): THREE.Group {
  const g = new THREE.Group();
  const y = hf.heightAt(at.x, at.y);
  const site = new THREE.Group();
  // fence
  const w = 7;
  for (let i = 0; i <= 6; i++) {
    for (const z of [-w / 2, w / 2]) site.add(box(0.1, 0.9, 0.1, PALETTE.orange, -w / 2 + (i * w) / 6, 0.45, z));
    for (const x of [-w / 2, w / 2]) site.add(box(0.1, 0.9, 0.1, PALETTE.orange, x, 0.45, -w / 2 + (i * w) / 6));
  }
  for (const z of [-w / 2, w / 2]) site.add(box(w, 0.08, 0.06, PALETTE.snow, 0, 0.75, z));
  for (const x of [-w / 2, w / 2]) site.add(box(0.06, 0.08, w, PALETTE.snow, x, 0.75, 0));
  site.add(box(1.2, 0.6, 1.2, PALETTE.stone, -1.5, 0.3, 1));
  site.add(box(0.8, 0.4, 2.2, PALETTE.woodLight, 1.2, 0.2, -0.8));
  site.position.set(at.x, y, at.y);
  site.rotation.y = yaw;
  g.add(site);
  if (line) {
    for (const p of line) {
      const sy = hf.heightAt(p.x, p.y);
      g.add(box(0.12, 1.4, 0.12, PALETTE.woodLight, p.x, sy + 0.7, p.y));
      g.add(box(0.16, 0.3, 0.16, PALETTE.orange, p.x, sy + 1.45, p.y));
    }
  }
  const merged = mergeStatic(g);
  const sign = signBoard(label, 4.6, 0.9, locked ? { bg: '#4a525c', fg: '#d9dee4' } : undefined);
  sign.position.set(at.x, y + 2.4, at.y);
  sign.rotation.y = yaw;
  merged.add(sign);
  const post = box(0.15, 2.0, 0.15, PALETTE.woodDark, at.x, y + 1, at.y - 0.1);
  merged.add(post);
  return merged;
}

/** Survey stakes along a lift line, every `step` metres. */
export function stakesAlong(a: THREE.Vector2, b: THREE.Vector2, step: number): THREE.Vector2[] {
  const out: THREE.Vector2[] = [];
  const len = a.distanceTo(b);
  for (let d = step; d < len - step / 2; d += step) out.push(new THREE.Vector2().lerpVectors(a, b, d / len));
  return out;
}
