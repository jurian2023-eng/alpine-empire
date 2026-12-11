import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { vertexColorMat } from './materials';

/**
 * Plain coloured materials (no texture, no glow, opaque) only differ in their
 * colour – they are merged into one mesh with vertex colours, one draw call
 * per roughness/metalness combination instead of one per colour.
 */
function plainKey(material: THREE.Material): string | null {
  const m = material as THREE.MeshStandardMaterial;
  if (!m.isMeshStandardMaterial || m.map || m.transparent || m.vertexColors || m.side !== THREE.FrontSide) return null;
  if (m.userData.keep || m.userData.lit) return null;
  if (m.emissiveIntensity > 0 && (m.emissive.r > 0 || m.emissive.g > 0 || m.emissive.b > 0)) return null;
  return `${m.roughness.toFixed(2)}|${m.metalness.toFixed(2)}|${m.flatShading ? 1 : 0}`;
}

function paint(g: THREE.BufferGeometry, color: THREE.Color): void {
  const n = g.getAttribute('position').count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    arr[i * 3] = color.r;
    arr[i * 3 + 1] = color.g;
    arr[i * 3 + 2] = color.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
}

/**
 * Bakes all plain meshes of a group into one mesh per material (plain
 * colours share one vertex-coloured material). Procedural
 * buildings consist of dozens of boxes; merging keeps draw calls low, which is
 * the main cost on mobile GPUs. Textured meshes (signs) and instanced meshes
 * are kept as they are.
 */
export function mergeStatic(group: THREE.Group): THREE.Group {
  group.updateMatrixWorld(true);
  const inverse = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const buckets = new Map<THREE.Material, { geos: THREE.BufferGeometry[]; cast: boolean }>();
  const plain = new Map<string, THREE.Material>();
  const keep: THREE.Object3D[] = [];
  const m = new THREE.Matrix4();
  group.traverse((o) => {
    if (o === group) return;
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || (mesh as unknown as THREE.InstancedMesh).isInstancedMesh) return;
    const material = mesh.material as THREE.Material;
    if (Array.isArray(mesh.material) || (material as THREE.MeshStandardMaterial).map || material.userData.keep) {
      keep.push(mesh);
      return;
    }
    m.multiplyMatrices(inverse, mesh.matrixWorld);
    let g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    g.applyMatrix4(m);
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    let target: THREE.Material = material;
    const key = plainKey(material);
    if (key) {
      const sm = material as THREE.MeshStandardMaterial;
      target = plain.get(key) ?? vertexColorMat(sm.roughness, sm.metalness, sm.flatShading);
      plain.set(key, target);
      paint(g, sm.color);
    }
    let bucket = buckets.get(target);
    if (!bucket) {
      bucket = { geos: [], cast: false };
      buckets.set(target, bucket);
    }
    bucket.geos.push(g);
    bucket.cast ||= mesh.castShadow;
    mesh.geometry.dispose();
  });
  const out = new THREE.Group();
  out.position.copy(group.position);
  out.quaternion.copy(group.quaternion);
  out.scale.copy(group.scale);
  out.userData = { ...group.userData };
  for (const [material, bucket] of buckets) {
    const merged = mergeGeometries(bucket.geos, false);
    bucket.geos.forEach((g) => g.dispose());
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, material);
    mesh.castShadow = bucket.cast;
    mesh.receiveShadow = true;
    out.add(mesh);
  }
  for (const k of keep) {
    // re-parent kept meshes with their transform relative to the group
    m.multiplyMatrices(inverse, k.matrixWorld);
    k.removeFromParent();
    m.decompose(k.position, k.quaternion, k.scale);
    out.add(k);
  }
  return out;
}
