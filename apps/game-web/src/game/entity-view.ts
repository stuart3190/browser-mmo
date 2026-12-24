import { lootModel } from './loot-model';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Matrix } from '@babylonjs/core/Maths/math.vector';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { Scene } from '@babylonjs/core/scene';
import type { WorldEntity } from '@mmo/schemas';
import { ActorModel, classCostume, type Appearance, type Costume } from './actor-model';
import { getGameData } from '@mmo/game-data';

/** Select rig, silhouette and palette from the authored creature or NPC role. */
function appearance(e: WorldEntity): Appearance {
  if (e.kind === 'player') return { kind: 'hero', costume: classCostume(e.refId) };
  if (e.kind === 'npc') {
    const role = e.refId?.split('.').at(-1) ?? '';
    const costume: Costume = /elder|keeper_rill|faction/.test(role)
      ? 'elder'
      : /merchant|innkeeper/.test(role)
        ? 'merchant'
        : /guard/.test(role)
          ? 'guard'
          : /survey|profession/.test(role)
            ? 'survey'
            : 'villager';
    return { kind: 'hero', costume };
  }
  const id = e.refId ?? '';
  if (id === 'enemy.greenvale.last_door_sentinel')
    return { kind: 'hero', costume: 'sentinel', scale: 1.35 };
  if (id === 'enemy.greenvale.brackenmaw') return { kind: 'wolf', theme: 'bracken', scale: 1.45 };
  if (id === 'enemy.greenvale.hollow_lantern') return { kind: 'lantern', theme: 'veil' };
  if (id === 'enemy.greenvale.siltbound_warden') return { kind: 'warden' };
  const def = getGameData().enemies.get(id);
  const name = def?.name ?? e.name;
  const bell = id.startsWith('enemy.bell.');
  const scale = bell ? 1.28 : /Veteran/.test(name) ? 1.13 : 1;
  if (/Bell Ox|Bristleback/.test(name)) return { kind: 'boar', scale };
  if (/Hart/.test(name)) return { kind: 'hart', scale };
  if (/Scorpion|Widow/.test(name)) return { kind: 'scorpion', scale };
  if (/Lurker/.test(name)) return { kind: 'lurker', scale };
  if (/Sandstrider/.test(name)) return { kind: 'strider', scale };
  if (/Frostfang/.test(name)) return { kind: 'wolf', theme: 'frost', scale };
  if (def?.modelId === 'greybox:humanoid') return { kind: 'hero', costume: 'outlaw', scale };
  if (def?.modelId === 'greybox:elemental')
    return {
      kind: 'lantern',
      theme: /Cinder|Ash/.test(name) ? 'ember' : bell ? 'gold' : 'veil',
      scale,
    };
  if (def?.modelId === 'greybox:construct')
    return { kind: 'warden', theme: bell ? 'gold' : 'stone', scale };
  return { kind: 'wolf', theme: bell ? 'bracken' : 'grey', scale };
}

interface View {
  entity: WorldEntity;
  mesh: Mesh;
  target: Vector3;
  targetRot: number;
}

/**
 * Renders replicated entities with animated rigs and smooths remote movement by
 * interpolating toward the latest server position.
 */
export class EntityViews {
  private readonly views = new Map<string, View>();
  private readonly actors = new Map<string, ActorModel>();
  private readonly cues = new Map<string, Mesh>();
  private ring: Mesh | undefined;
  private ringTarget: string | null = null;
  private readonly flashes = new Map<string, number>();
  private readonly baseEmissive = new Map<string, Color3>();

  constructor(
    private readonly scene: Scene,
    private localEntityId: string,
  ) {}

  /** Drops every remote entity (used after a reconnect, before the new zone snapshot). */
  reset(localEntityId: string): void {
    for (const id of [...this.views.keys()]) this.remove(id);
    this.localEntityId = localEntityId;
  }

  upsert(entity: WorldEntity): void {
    if (entity.id === this.localEntityId) return; // local player is rendered by PlayerController
    const previousCue = this.cues.get(entity.id);
    if (!entity.attackCue || entity.dead) {
      previousCue?.material?.dispose();
      previousCue?.dispose();
      this.cues.delete(entity.id);
    } else if (!previousCue) {
      const sector = entity.attackCue.cleave;
      const cue = sector
        ? MeshBuilder.CreateRibbon(
            `bite_${entity.id}`,
            {
              pathArray: [
                Array.from({ length: 25 }, () => Vector3.Zero()),
                Array.from({ length: 25 }, (_, i) => {
                  const a = -sector.arc / 2 + (sector.arc * i) / 24;
                  return new Vector3(
                    Math.sin(a) * entity.attackCue!.range,
                    0,
                    Math.cos(a) * entity.attackCue!.range,
                  );
                }),
              ],
              sideOrientation: 2,
            },
            this.scene,
          )
        : MeshBuilder.CreateTorus(
            `bite_${entity.id}`,
            {
              diameter: entity.attackCue.range * 2,
              thickness: entity.attackCue.groundPosition ? 0.24 : 0.14,
              tessellation: 40,
            },
            this.scene,
          );
      const mat = new StandardMaterial(`bite_mat_${entity.id}`, this.scene);
      if (sector) mat.alpha = 0.55;
      mat.emissiveColor = sector
        ? new Color3(1, 0.65, 0.1)
        : entity.attackCue.groundPosition
          ? new Color3(0.2, 0.85, 1)
          : entity.refId === 'enemy.greenvale.hollow_lantern'
            ? new Color3(0.75, 0.35, 1)
            : new Color3(1, 0.65, 0.1);
      mat.disableLighting = true;
      cue.material = mat;
      cue.isPickable = false;
      this.cues.set(entity.id, cue);
    }
    const existing = this.views.get(entity.id);
    if (existing) {
      if (existing.entity.dead !== entity.dead) this.setDead(entity.id, entity.dead ?? false);
      existing.entity = entity;
      existing.target.set(entity.position.x, existing.target.y, entity.position.z);
      existing.targetRot = entity.rotationY;
      return;
    }
    const mesh = this.createMesh(entity);
    const y = mesh.position.y;
    mesh.position.set(entity.position.x, y, entity.position.z);
    mesh.rotation.y = entity.rotationY;
    this.views.set(entity.id, {
      entity,
      mesh,
      target: new Vector3(entity.position.x, y, entity.position.z),
      targetRot: entity.rotationY,
    });
    if (entity.dead) this.setDead(entity.id, true);
  }

  move(entityId: string, x: number, _y: number, z: number, rotationY: number): void {
    const v = this.views.get(entityId);
    if (!v) return;
    v.target.set(x, v.target.y, z);
    v.targetRot = rotationY;
    v.entity.position = { x, y: 0, z };
  }

  remove(entityId: string): void {
    const v = this.views.get(entityId);
    if (!v) return;
    const actor = this.actors.get(entityId);
    if (actor) {
      actor.dispose();
      this.actors.delete(entityId);
    } else {
      v.mesh.material?.dispose();
      v.mesh.dispose();
    }
    const cue = this.cues.get(entityId);
    cue?.material?.dispose();
    cue?.dispose();
    this.cues.delete(entityId);
    this.flashes.delete(entityId);
    this.baseEmissive.delete(entityId);
    this.views.delete(entityId);
  }

  update(dtSeconds: number): void {
    const k = Math.min(1, dtSeconds * 12);
    for (const [id, left] of this.flashes) {
      if (left - dtSeconds > 0) {
        this.flashes.set(id, left - dtSeconds);
        continue;
      }
      this.flashes.delete(id);
      const mat = this.views.get(id)?.mesh.material as StandardMaterial | null | undefined;
      const base = this.baseEmissive.get(id);
      if (mat && base) mat.emissiveColor = base;
      this.baseEmissive.delete(id);
    }
    if (this.ring) {
      const t = this.ringTarget ? this.views.get(this.ringTarget) : undefined;
      this.ring.isVisible = t !== undefined;
      if (t) this.ring.position.set(t.mesh.position.x, 0.05, t.mesh.position.z);
    }
    for (const [id, cue] of this.cues) {
      const v = this.views.get(id);
      if (v) {
        const centre = v.entity.attackCue?.groundPosition;
        cue.position.set(centre?.x ?? v.target.x, 0.07, centre?.z ?? v.target.z);
        cue.rotation.y = v.entity.attackCue?.cleave?.heading ?? 0;
      }
    }
    for (const v of this.views.values()) {
      const distance = Vector3.Distance(v.mesh.position, v.target);
      this.actors.get(v.entity.id)?.update(dtSeconds, distance * 12);
      Vector3.LerpToRef(v.mesh.position, v.target, k, v.mesh.position);
      const angle = v.targetRot - v.mesh.rotation.y;
      v.mesh.rotation.y += Math.atan2(Math.sin(angle), Math.cos(angle)) * k;
      if (v.entity.kind === 'pickup') v.mesh.rotation.y += dtSeconds * 1.5;
    }
  }

  /** Maps a picked mesh back to its entity (null for the local player, world props, ground). */
  /** World position of an entity's mesh (effects). */
  meshPosition(entityId: string): Vector3 | null {
    return this.views.get(entityId)?.mesh.position ?? null;
  }

  /** Current (smoothed) positions of replicated entities, for the minimap. */
  markers(): { id: string; kind: WorldEntity['kind']; x: number; z: number; dead: boolean }[] {
    return [...this.views.values()].map((v) => ({
      id: v.entity.id,
      kind: v.entity.kind,
      x: v.mesh.position.x,
      z: v.mesh.position.z,
      dead: v.entity.dead ?? false,
    }));
  }

  entityIdOfMesh(mesh: AbstractMesh): string | null {
    let node: AbstractMesh | null = mesh;
    while (node) {
      if (this.views.has(node.name)) return node.name;
      node = node.parent as AbstractMesh | null;
    }
    return null;
  }

  /** Corpses lie on their side and turn grey. */
  setDead(entityId: string, dead: boolean): void {
    const v = this.views.get(entityId);
    if (!v) return;
    v.entity = { ...v.entity, dead };
    v.mesh.rotation.z = dead ? Math.PI / 2 : 0;
    const actor = this.actors.get(entityId);
    if (actor) {
      actor.setDead(dead);
      v.target.y = dead ? 0.25 : actor.standingY;
    }
  }

  /** Selection ring under the current target. */
  setTarget(entityId: string | null): void {
    this.ringTarget = entityId;
    if (!this.ring) {
      this.ring = MeshBuilder.CreateTorus(
        'target_ring',
        { diameter: 1.8, thickness: 0.08, tessellation: 32 },
        this.scene,
      );
      const m = new StandardMaterial('target_ring_mat', this.scene);
      m.emissiveColor = new Color3(1, 0.3, 0.2);
      m.disableLighting = true;
      this.ring.material = m;
      this.ring.isPickable = false;
    }
    this.ring.isVisible = entityId !== null && this.views.has(entityId);
  }

  /** CSS-pixel screen coordinates of an entity (floating text, automation). */
  screenPosition(entityId: string, scene: Scene): { x: number; y: number } | null {
    const v = this.views.get(entityId);
    return v ? projectToScreen(scene, v.mesh.getAbsolutePosition()) : null;
  }

  /** Brief red flash when an entity is hit (driven by update(), no timers). */
  flash(entityId: string): void {
    const v = this.views.get(entityId);
    const mat = v?.mesh.material as StandardMaterial | null | undefined;
    if (!v || !mat) return;
    if (!this.flashes.has(entityId)) this.baseEmissive.set(entityId, mat.emissiveColor.clone());
    this.flashes.set(entityId, 0.15);
    mat.emissiveColor = new Color3(0.7, 0.12, 0.08);
  }

  /** Nearest entity of a kind within range of a point (client-side hint only; server re-checks). */
  nearest(
    kind: WorldEntity['kind'],
    from: Vector3,
    range: number,
    filter: (e: WorldEntity) => boolean = () => true,
  ): WorldEntity | undefined {
    let best: { e: WorldEntity; d: number } | undefined;
    for (const v of this.views.values()) {
      if (v.entity.kind !== kind || !filter(v.entity)) continue;
      const d = Math.hypot(v.entity.position.x - from.x, v.entity.position.z - from.z);
      if (d <= range && (!best || d < best.d)) best = { e: v.entity, d };
    }
    return best?.e;
  }

  attack(entityId: string): void {
    this.actors.get(entityId)?.attack();
  }

  private createMesh(e: WorldEntity): Mesh {
    if (e.kind === 'player' || e.kind === 'npc' || e.kind === 'enemy') {
      const actor = new ActorModel(this.scene, e.id, appearance(e));
      this.actors.set(e.id, actor);
      return actor.mesh;
    }
    const mat = new StandardMaterial(`mat_${e.id}`, this.scene);
    let mesh: Mesh;
    if (e.kind === 'pickup' || e.kind === 'resource_node') {
      mesh = lootModel(this.scene, e, mat);
    } else {
      mesh = MeshBuilder.CreateSphere(e.id, { diameter: 1 }, this.scene);
      mesh.position.y = 0.5;
      mat.diffuseColor = new Color3(0.8, 0.2, 0.2);
    }
    mesh.material = mat;
    return mesh;
  }
}

/** Projects a world position to CSS-pixel page coordinates. */
export function projectToScreen(scene: Scene, world: Vector3): { x: number; y: number } | null {
  const engine = scene.getEngine();
  if (!scene.activeCamera) return null;
  const p = Vector3.Project(
    world,
    Matrix.Identity(),
    scene.getTransformMatrix(),
    scene.activeCamera.viewport.toGlobal(engine.getRenderWidth(), engine.getRenderHeight()),
  );
  if (p.z < 0 || p.z > 1) return null; // behind the camera
  const scale = engine.getHardwareScalingLevel();
  const rect = engine.getRenderingCanvasClientRect();
  return { x: p.x * scale + (rect?.left ?? 0), y: p.y * scale + (rect?.top ?? 0) };
}
