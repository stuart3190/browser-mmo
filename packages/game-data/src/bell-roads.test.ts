import { expect, it } from 'vitest';
import {
  applyExperience,
  getGameData,
  PLAYER_COLLISION_RADIUS,
  questAvailability,
  type QuestRecord,
  xpForKill,
} from './index';
const gd = getGameData();
const world = gd.raw.worldCatalog!;

it('keeps all 35 story quests reachable solo from level one with only mandatory kills and story rewards', () => {
  const completed = new Map<string, QuestRecord>();
  let progress = { level: 1, xp: 0 };
  let id = 'quest.greenvale.wolves_at_the_edge';
  const gain = (xp: number) => {
    progress = applyExperience(gd.raw.experienceCurve, progress, xp);
  };
  while (id) {
    const q = gd.quest(id);
    expect(questAvailability(q, progress.level, completed).ok, q.id).toBe(true);
    for (const o of q.objectives)
      if (o.kind === 'kill') {
        const enemy = gd.enemy(o.enemyId);
        for (let i = 0; i < o.count; i++)
          gain(
            xpForKill(
              gd.raw.combatRules,
              enemy.xpReward,
              enemy.level,
              progress.level,
              gd.raw.experienceCurve,
            ),
          );
      }
    gain(q.rewards.xp);
    completed.set(id, {
      questId: id,
      status: 'completed',
      progress: {},
      acceptedAt: null,
      completedAt: null,
    });
    const next = gd.raw.quests.filter((d) => d.prerequisites.includes(id));
    expect(next.length).toBeLessThanOrEqual(1);
    if (next[0]?.id.startsWith('quest.bell.'))
      expect(next[0]!.giverNpcId).toBe(q.turnInNpcId ?? q.giverNpcId);
    id = next[0]?.id ?? '';
  }
  expect(completed.size).toBe(35);
  expect(completed.has('quest.bell.veiled_spires')).toBe(true);
  expect(progress.level).toBe(50);
});
it('allows the complete voyage with no side quest or kill XP past Greenvale', () => {
  let progress = { level: 4, xp: 0 };
  for (const q of gd.raw.quests.filter((q) => q.id.startsWith('quest.bell.'))) {
    expect(progress.level, q.id).toBe(q.minLevel);
    progress = applyExperience(gd.raw.experienceCurve, progress, q.rewards.xp);
  }
  expect(progress).toMatchObject({ level: 50, xp: 0 });
});
it('places every continental recipe, catalyst, encounter and quest goal inside the correct region', () => {
  const forges = new Set<string>();
  const gifts = new Set<string>();
  for (const r of world.regions.filter((r) => r.id !== world.enclave.regionId)) {
    const slug = r.id.split('.').at(-1)!;
    const spawns = gd.chunksForZone(r.zoneId).flatMap((c) => c.spawnPoints);
    const collision = gd.collisionWorld(r.zoneId);
    const byRef = new Set(spawns.map((s) => s.refId));
    const sources = new Set(spawns.filter((s) => s.kind === 'resource_node').map((s) => s.refId));
    for (const s of spawns) {
      expect(collision.overlaps(s.position, PLAYER_COLLISION_RADIUS), s.id).toBe(false);
      if (s.kind !== 'enemy') continue;
      const table = gd.lootTables.get(gd.enemy(s.refId).lootTableId!)!;
      for (const item of table.entries) sources.add(item.itemTemplateId);
    }
    for (const l of world.locations.filter((l) => l.zoneId === r.zoneId)) {
      expect(collision.overlaps(l.position, PLAYER_COLLISION_RADIUS), l.id).toBe(false);
    }
    for (const key of ['bell', 'side', 'bounty']) {
      const q = gd.quest('quest.' + key + '.' + slug);
      expect(byRef.has(q.turnInNpcId ?? q.giverNpcId!)).toBe(true);
      for (const o of q.objectives) {
        if (o.kind === 'kill') expect(byRef.has(o.enemyId)).toBe(true);
        if (o.kind === 'talk') expect(byRef.has(o.npcId)).toBe(true);
        if (o.kind === 'collect') expect(sources.has(o.itemTemplateId)).toBe(true);
        if (o.kind === 'explore') expect(o.zoneId).toBe(r.zoneId);
      }
      for (const item of q.rewards.items)
        if (gd.template(item.itemTemplateId).equipment) gifts.add(item.itemTemplateId);
    }
    const services = gd.raw.serviceOffers!.filter((o) =>
      o.id.startsWith('service.bell.' + slug + '.'),
    );
    expect(services.filter((o) => o.kind === 'craft')).toHaveLength(3);
    for (const service of services) {
      expect(byRef.has(service.npcId)).toBe(true);
      for (const cost of service.inputs)
        expect(sources.has(cost.itemTemplateId), service.id).toBe(true);
      if (service.kind === 'craft') {
        const t = gd.template(service.output!.itemTemplateId);
        expect(t.requiredLevel).toBeLessThanOrEqual(r.levelBand.min);
        expect(t.equipment?.weapon).toBeTruthy();
        forges.add(t.id);
      }
    }
  }
  expect(forges.size).toBe(15);
  expect(gifts.size).toBe(5);
});

it('connects every road to its town and keeps the full carriageway clear for a player', () => {
  const key = ({ x, z }: { x: number; z: number }) => x + ',' + z;
  for (const region of world.regions) {
    const roads = world.roads.filter((road) => road.zoneId === region.zoneId);
    const collision = gd.collisionWorld(region.zoneId);
    const reached = new Set([key(gd.zone(region.zoneId).defaultSpawn)]);
    for (let before = 0; before !== reached.size;) {
      before = reached.size;
      for (const road of roads)
        if (road.points.some((p) => reached.has(key(p))))
          for (const p of road.points) reached.add(key(p));
    }
    for (const road of roads) {
      expect(reached.has(key(road.points[0]!)), road.id).toBe(true);
      for (let i = 1; i < road.points.length; i++) {
        const a = road.points[i - 1]!,
          b = road.points[i]!;
        // Split long diagonals so the grid lookup stays local even on 5 km roads.
        const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 32);
        let prev: { x: number; z: number } = a;
        for (let j = 1; j <= steps; j++) {
          const next = { x: a.x + ((b.x - a.x) * j) / steps, z: a.z + ((b.z - a.z) * j) / steps };
          if (collision.sweepBlocked(prev, next, road.width / 2 + PLAYER_COLLISION_RADIUS))
            throw Error(road.id + ' is obstructed near ' + key(next));
          prev = next;
        }
      }
    }
    for (const l of world.locations.filter((l) => l.zoneId === region.zoneId && l.kind === 'port'))
      expect(reached.has(key(l.position)), l.name).toBe(true);
  }
});
