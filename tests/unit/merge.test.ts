import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { litMat, mat } from '../../src/render/materials';
import { mergeStatic } from '../../src/render/merge';

describe('mergeStatic (draw-call reduction)', () => {
  it('merges plain colours into one vertex-coloured mesh and keeps glowing parts separate', () => {
    const g = new THREE.Group();
    const a = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat('#c8352e'));
    const b = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat('#13294b'));
    b.position.set(3, 0, 0);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), litMat('#fff6d8', '#fff1c4', 0.8, 3.5));
    g.add(a, b, lamp);
    const out = mergeStatic(g);
    const meshes = out.children as THREE.Mesh[];
    expect(meshes).toHaveLength(2);
    const plain = meshes.find((m) => (m.material as THREE.MeshStandardMaterial).vertexColors)!;
    const colors = plain.geometry.getAttribute('color');
    expect(colors.count).toBe(plain.geometry.getAttribute('position').count);
    // both source colours survive in the vertex colours
    const red = new THREE.Color('#c8352e');
    const navy = new THREE.Color('#13294b');
    const has = (c: THREE.Color) => Array.from({ length: colors.count }, (_, i) => i).some((i) => Math.abs(colors.getX(i) - c.r) < 1e-6 && Math.abs(colors.getZ(i) - c.b) < 1e-6);
    expect(has(red)).toBe(true);
    expect(has(navy)).toBe(true);
    // the glowing lamp keeps its own material (night lighting changes it)
    expect(meshes.some((m) => m.material === lamp.material)).toBe(true);
  });

  it('different roughness stays in a separate draw call', () => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat('#ffffff')));
    g.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat('#9fd6f5', { roughness: 0.15, metalness: 0.4 })));
    expect(mergeStatic(g).children).toHaveLength(2);
  });
});
