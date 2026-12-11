import * as THREE from 'three';
import { MapControls } from 'three/addons/controls/MapControls.js';
import type { HeightField } from './heightfield';

export type CameraViewId = 'overview' | 'village' | 'lift' | 'chairlift' | 'glacier' | 'larch';

interface ViewDef {
  target: THREE.Vector3;
  /** Horizontal angle (radians, 0 = looking towards -z). */
  azimuth: number;
  /** Angle from vertical. */
  polar: number;
  /** Distance for a 16:10 screen – narrow screens move further back. */
  distance: number;
}

const BASE_AZIMUTH = Math.atan2(0.4, 0.86);

export const CAMERA_VIEWS: Record<CameraViewId, ViewDef> = {
  overview: { target: new THREE.Vector3(4, 30, -22), azimuth: BASE_AZIMUTH, polar: 1.33, distance: 250 },
  village: { target: new THREE.Vector3(-18, 2, 32), azimuth: BASE_AZIMUTH - 0.15, polar: 1.12, distance: 62 },
  lift: { target: new THREE.Vector3(1, 11, -3), azimuth: BASE_AZIMUTH + 0.25, polar: 1.1, distance: 72 },
  chairlift: { target: new THREE.Vector3(42, 18, -18), azimuth: BASE_AZIMUTH + 0.2, polar: 1.12, distance: 92 },
  glacier: { target: new THREE.Vector3(-70, 30, -28), azimuth: BASE_AZIMUTH - 0.35, polar: 1.2, distance: 150 },
  larch: { target: new THREE.Vector3(104, 16, -10), azimuth: BASE_AZIMUTH + 0.1, polar: 1.15, distance: 110 },
};

/** Map bounds for the camera target. */
const BOUNDS = { minX: -120, maxX: 120, minZ: -95, maxZ: 75 };

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/**
 * Touch-first map camera: one finger pans over the ground, two fingers pinch
 * to zoom and twist to rotate (limited), mouse: left = pan, right = rotate,
 * wheel = zoom towards the cursor. Preset views fly smoothly; any user input
 * cancels a running flight.
 */
export class CameraRig {
  readonly controls: MapControls;
  private flight: { from: THREE.Spherical; to: THREE.Spherical; fromTarget: THREE.Vector3; toTarget: THREE.Vector3; t: number; duration: number } | null = null;
  private spherical = new THREE.Spherical();
  private offset = new THREE.Vector3();
  private aspect = 1;
  current: CameraViewId | null = 'overview';
  onUserInput: (() => void) | null = null;

  constructor(private camera: THREE.PerspectiveCamera, dom: HTMLElement, private hf: HeightField) {
    const c = new MapControls(camera, dom);
    c.enableDamping = true;
    c.dampingFactor = 0.09;
    c.screenSpacePanning = false;
    c.minDistance = 22;
    c.maxDistance = 300;
    c.minPolarAngle = 0.45;
    c.maxPolarAngle = 1.36;
    c.minAzimuthAngle = BASE_AZIMUTH - 1.05;
    c.maxAzimuthAngle = BASE_AZIMUTH + 1.05;
    c.zoomToCursor = true;
    c.zoomSpeed = 1.1;
    c.rotateSpeed = 0.6;
    c.panSpeed = 1.0;
    c.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
    c.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };
    c.addEventListener('start', this.onStart);
    c.addEventListener('change', this.clamp);
    this.controls = c;
  }

  private onStart = () => {
    this.flight = null;
    this.current = null;
    this.onUserInput?.();
  };

  /** Keeps the target inside the resort and on the ground. */
  private clamp = () => {
    const t = this.controls.target;
    const cx = THREE.MathUtils.clamp(t.x, BOUNDS.minX, BOUNDS.maxX);
    const cz = THREE.MathUtils.clamp(t.z, BOUNDS.minZ, BOUNDS.maxZ);
    if (cx !== t.x || cz !== t.z) {
      // shift camera along with the clamped target so panning stops softly
      this.camera.position.x += cx - t.x;
      this.camera.position.z += cz - t.z;
      t.x = cx;
      t.z = cz;
    }
    // never let the camera dip into the terrain
    const ground = this.hf.heightAt(this.camera.position.x, this.camera.position.z) + 4;
    if (this.camera.position.y < ground) this.camera.position.y = ground;
  };

  setAspect(aspect: number): void {
    this.aspect = aspect;
  }

  private distanceFor(view: ViewDef): number {
    // Narrow (portrait) screens: move back a little, but frame the resort
    // itself rather than the whole panorama – otherwise buildings and lifts
    // become tiny on phones (iPhone finding). Pinch-zoom still shows more.
    const factor = this.aspect >= 1.4 ? 1 : Math.min(1.45, Math.sqrt(1.4 / Math.max(0.4, this.aspect)));
    return Math.min(this.controls.maxDistance, view.distance * factor);
  }

  goTo(id: CameraViewId, instant = false): void {
    const view = CAMERA_VIEWS[id];
    this.current = id;
    const to = new THREE.Spherical(this.distanceFor(view), view.polar, view.azimuth);
    const toTarget = view.target.clone();
    if (instant) {
      this.flight = null;
      this.apply(to, toTarget);
      return;
    }
    this.offset.subVectors(this.camera.position, this.controls.target);
    const from = new THREE.Spherical().setFromVector3(this.offset);
    // take the short way round
    while (to.theta - from.theta > Math.PI) to.theta -= Math.PI * 2;
    while (from.theta - to.theta > Math.PI) to.theta += Math.PI * 2;
    this.flight = { from, to, fromTarget: this.controls.target.clone(), toTarget, t: 0, duration: 1.1 };
  }

  /** Smoothly centres the camera on a point without changing the angle. */
  focus(point: THREE.Vector3, distance?: number): void {
    this.offset.subVectors(this.camera.position, this.controls.target);
    const from = new THREE.Spherical().setFromVector3(this.offset);
    const to = from.clone();
    if (distance) to.radius = Math.min(from.radius, distance);
    this.current = null;
    this.flight = { from, to, fromTarget: this.controls.target.clone(), toTarget: point.clone(), t: 0, duration: 0.8 };
  }

  private apply(s: THREE.Spherical, target: THREE.Vector3): void {
    this.controls.target.copy(target);
    this.offset.setFromSpherical(s);
    this.camera.position.copy(target).add(this.offset);
    this.camera.lookAt(target);
    this.controls.update();
  }

  update(dt: number): void {
    if (this.flight) {
      const f = this.flight;
      f.t = Math.min(1, f.t + dt / f.duration);
      const k = ease(f.t);
      this.spherical.set(
        f.from.radius + (f.to.radius - f.from.radius) * k,
        f.from.phi + (f.to.phi - f.from.phi) * k,
        f.from.theta + (f.to.theta - f.from.theta) * k,
      );
      const target = f.fromTarget.clone().lerp(f.toTarget, k);
      this.apply(this.spherical, target);
      if (f.t >= 1) this.flight = null;
      return;
    }
    this.controls.update();
  }

  get flying(): boolean {
    return this.flight !== null;
  }

  info(): { target: number[]; distance: number; azimuth: number; polar: number; view: CameraViewId | null } {
    this.offset.subVectors(this.camera.position, this.controls.target);
    this.spherical.setFromVector3(this.offset);
    const t = this.controls.target;
    return {
      target: [t.x, t.y, t.z].map((v) => Math.round(v * 10) / 10),
      distance: Math.round(this.spherical.radius * 10) / 10,
      azimuth: Math.round(this.spherical.theta * 1000) / 1000,
      polar: Math.round(this.spherical.phi * 1000) / 1000,
      view: this.current,
    };
  }

  dispose(): void {
    this.controls.removeEventListener('start', this.onStart);
    this.controls.removeEventListener('change', this.clamp);
    this.controls.dispose();
  }
}
