import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Bakes all plain meshes of a group into one mesh per material. Procedural
 * buildings consist of dozens of boxes; merging keeps draw calls low, which is
 * the main cost on mobile GPUs. Textured meshes (signs) and instanced meshes
 * are kept as they are.
 */
export function mergeStatic(group: THREE.Group): THREE.Group {
  group.updateMatrixWorld(true);
  const inverse = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const buckets = new Map<THREE.Material, { geos: THREE.BufferGeometry[]; cast: boolean }>();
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
    let bucket = buckets.get(material);
    if (!bucket) {
      bucket = { geos: [], cast: false };
      buckets.set(material, bucket);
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
