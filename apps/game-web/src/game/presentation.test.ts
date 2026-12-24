import { expect, it } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Scene } from '@babylonjs/core/scene';
import { Effects } from './effects';
import { EntityViews } from './entity-view';
import { ActorModel } from './actor-model';

it('shares contact geometry, with each costume and its shadow released independently', () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  try {
    void scene.defaultMaterial;
    const materials = scene.materials.length;
    const a = new ActorModel(scene, 'a', { kind: 'hero', costume: 'warrior' });
    const b = new ActorModel(scene, 'b', { kind: 'hero', costume: 'ranger' });
    const shadow = scene.getMeshByName('b_shadow')!;
    expect(shadow.geometry).toBeTruthy();
    expect(scene.getMeshByName('a_shadow')!.geometry).toBe(shadow.geometry);
    expect(shadow.isPickable).toBe(false);
    a.dispose();
    b.mesh.position.set(4, 1, -7);
    b.update(0.1, 3);
    expect([shadow.position.x, shadow.position.z]).toEqual([4, -7]);
    b.dispose();
    expect(scene.meshes).toHaveLength(0);
    expect(scene.materials).toHaveLength(materials);
  } finally {
    scene.dispose();
    engine.dispose();
  }
});

it('tracks smoothed target movement exactly without stealing clicks or leaving markers after a zone change', () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  try {
    void scene.defaultMaterial;
    const materials = scene.materials.length;
    const views = new EntityViews(scene, 'local');
    views.upsert({
      id: 'wolf',
      kind: 'enemy',
      name: 'Grey Wolf',
      position: { x: 4, y: 0, z: -7 },
      rotationY: 0,
      refId: null,
      characterId: null,
      dead: false,
    });
    views.setTarget('wolf');
    views.setTarget('wolf');
    const ring = scene.getMeshByName('target_ring')!;
    expect(ring.isPickable).toBe(false);
    expect(ring.position.x).toBe(4);
    views.move('wolf', 8, 0, 12, 0);
    views.update(0.05);
    expect(ring.position.x).toBe(views.meshPosition('wolf')!.x);
    expect(ring.position.z).toBe(views.meshPosition('wolf')!.z);
    views.reset('next');
    expect(scene.meshes).toHaveLength(0);
    expect(scene.materials).toHaveLength(materials);
  } finally {
    scene.dispose();
    engine.dispose();
  }
});

it('batches each projectile into a single non-pickable mesh and expires it in a quarter second', () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  try {
    const fx = new Effects(scene);
    const from = new Vector3(0, 0, 0),
      to = new Vector3(8, 0, 4);
    fx.projectile(from, to, '#ffa842');
    fx.projectile(to, from, '#4dc5ff');
    to.x = 14;
    fx.update(0.125);
    expect(scene.meshes).toHaveLength(2);
    const [a, b] = scene.meshes;
    expect(a!.isPickable).toBe(false);
    expect(a!.material).toBe(b!.material);
    expect(a!.position.x).toBe(4);
    expect(a!.position.z).toBe(2);
    fx.update(0.125);
    expect(scene.meshes).toHaveLength(0);
  } finally {
    scene.dispose();
    engine.dispose();
  }
});
