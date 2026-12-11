import * as THREE from 'three';
import { litMat, mat, PALETTE } from './materials';

/** Low-level mesh helpers used by the procedural builders. */

export function box(w: number, h: number, d: number, color: string, x = 0, y = 0, z = 0, opts?: Parameters<typeof mat>[1]): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, opts));
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export function cylinder(rTop: number, rBottom: number, h: number, color: string, segments = 8, opts?: Parameters<typeof mat>[1]): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, h, segments), mat(color, opts));
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Gable roof prism along x: width (x), depth (z, span), ridge height. */
export function gableRoof(width: number, depth: number, height: number, color: string): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.moveTo(-depth / 2, 0);
  shape.lineTo(depth / 2, 0);
  shape.lineTo(0, height);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
  geo.translate(0, 0, -width / 2);
  geo.rotateY(Math.PI / 2);
  const m = new THREE.Mesh(geo, mat(color));
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Simple chalet roof with snow cover, returns a group positioned at y=0 eave height. */
export function snowyRoof(width: number, depth: number, height: number): THREE.Group {
  const g = new THREE.Group();
  const roof = gableRoof(width, depth, height, PALETTE.roof);
  g.add(roof);
  const snow = gableRoof(width * 0.97, depth * 1.0, height * 1.0, PALETTE.snow);
  snow.position.y = 0.2;
  g.add(snow);
  return g;
}

/** Warm window – glows brighter at night (see setNightLevel). */
export function windowPane(w: number, h: number, lit = true): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.08), lit ? windowMaterial() : mat('#2c3e55'));
  return m;
}

export function windowMaterial(): THREE.MeshStandardMaterial {
  return litMat(PALETTE.windowWarm, '#ffb347', 0.55, 2.2);
}

/** Large glass fronts: cool reflective tint by day, warm glow at night. */
export function glassMaterial(): THREE.MeshStandardMaterial {
  return litMat('#8fb4cc', '#ffb347', 0.02, 1.6);
}

/** Lamp head material (street lamps, station lights). */
export function lampMaterial(): THREE.MeshStandardMaterial {
  return litMat('#fff4d6', '#ffd58a', 0.1, 3.2);
}

/** Canvas based sign texture (no external fonts). */
export function signTexture(text: string, opts: { bg?: string; fg?: string; width?: number; height?: number; font?: string } = {}): THREE.CanvasTexture {
  const w = opts.width ?? 512;
  const h = opts.height ?? 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = opts.bg ?? PALETTE.navy;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = Math.max(4, h * 0.05);
    ctx.strokeRect(ctx.lineWidth, ctx.lineWidth, w - ctx.lineWidth * 2, h - ctx.lineWidth * 2);
    ctx.fillStyle = opts.fg ?? PALETTE.gold;
    let size = Math.round(h * 0.46);
    const family = '"Avenir Next", "Segoe UI", Helvetica, Arial, sans-serif';
    ctx.font = opts.font ?? `700 ${size}px ${family}`;
    if (!opts.font) {
      // shrink to fit, keeping a margin inside the gold frame
      while (size > 10 && ctx.measureText(text).width > w * 0.86) {
        size -= 2;
        ctx.font = `700 ${size}px ${family}`;
      }
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2, h / 2 + h * 0.03);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Signs use a lit standard material so they darken at night like the world. */
export function signBoard(text: string, w: number, h: number, opts?: Parameters<typeof signTexture>[1]): THREE.Mesh {
  const tex = signTexture(text, opts);
  const material = new THREE.MeshStandardMaterial({ map: tex, emissive: new THREE.Color('#ffffff'), emissiveMap: tex, emissiveIntensity: 0.25, roughness: 0.8 });
  material.userData.sign = true;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
  return m;
}

/** Disposes geometries and textures of a subtree (materials are cached). */
export function disposeObject(obj: THREE.Object3D): void {
  obj.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
    if (material && !Array.isArray(material) && (material instanceof THREE.MeshBasicMaterial || material.userData.sign || material.userData.owned)) {
      (material as THREE.MeshBasicMaterial).map?.dispose();
      material.dispose();
    }
  });
}
