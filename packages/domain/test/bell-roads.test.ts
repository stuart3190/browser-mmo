import { expect, it } from 'vitest';
import { eq, sql } from 'drizzle-orm';
import { schema } from '@mmo/db';
import { uuidv7 } from '@mmo/shared';
import {
  acceptQuest,
  exchangeAtNpc,
  getQuestLog,
  harvestResource,
  npcDialogue,
  processKillEvent,
  recordExploration,
  recordKill,
  recordNpcTalk,
  turnInQuest,
} from '../src/index';
import { expectCode, makePlayer, setupContext } from './helpers';

const ctx = setupContext();

// Domain fixture. Supply the same authoritative events as realtime would after arrival.
// This tests all newly authored quests, payouts and handoffs, not pathfinding or combat balance.
it('plays all Bell Roads chapters, settlement jobs and bounties against PostgreSQL', async () => {
  const p = await makePlayer(ctx);
  const { characterId } = p;
  const gd = ctx.gameData;
  const log = () => getQuestLog(ctx.db, ctx, characterId);
  expect((await log()).some((q) => q.questId.startsWith('quest.bell.'))).toBe(false);
  await ctx.db
    .update(schema.characters)
    .set({ level: 4, xp: 0 })
    .where(eq(schema.characters.id, characterId));
  await expectCode(
    acceptQuest(ctx, {
      characterId,
      questId: 'quest.bell.amber_coast',
      npcId: 'npc.greenvale.elder_maren',
    }),
    'QUEST_NOT_AVAILABLE',
  );
  await ctx.db.insert(schema.characterQuests).values({
    characterId,
    questId: 'quest.greenvale.marches_home',
    status: 'completed',
    acceptedAt: new Date(),
    completedAt: new Date(),
    rewardedAt: new Date(),
  });
  const stories = gd.raw.quests.filter((q) => q.id.startsWith('quest.bell.'));
  expect(stories).toHaveLength(23);
  for (const story of stories) {
    const slug = story.id.slice('quest.bell.'.length);
    const zoneId = gd.raw.worldCatalog!.locations.find(
      (l) => l.id === 'location.' + slug + '.town',
    )!.zoneId;
    const spawns = gd.chunksForZone(zoneId).flatMap((c) => c.spawnPoints);
    for (const q of [story, gd.quest('quest.side.' + slug), gd.quest('quest.bounty.' + slug)]) {
      const request = { characterId, questId: q.id, npcId: q.giverNpcId! };
      const dialogue = await npcDialogue(ctx.db, ctx, characterId, request.npcId);
      expect(dialogue.quests.find((entry) => entry.quest.questId === q.id)?.action, q.id).toBe(
        'accept',
      );
      await acceptQuest(ctx, request);
      if (q === story)
        await ctx.db
          .update(schema.characters)
          .set({ zoneId })
          .where(eq(schema.characters.id, characterId));
      for (const o of q.objectives) {
        if (o.kind === 'kill') {
          const killId = uuidv7();
          await recordKill(ctx.db, {
            killId,
            characterId,
            recipients: [characterId],
            lootCharacterId: characterId,
            enemyId: o.enemyId,
            zoneId,
            spawnPointId: spawns.find((s) => s.refId === o.enemyId)!.id,
            groupId: null,
            diedAt: new Date(),
            respawnAt: new Date(Date.now() + 60000),
          });
          expect((await processKillEvent(ctx, killId)).status).toBe('rewarded');
        } else if (o.kind === 'explore') {
          const position = gd.zone(zoneId).landmarks.find((l) => l.id === o.areaId)!.position;
          expect(await recordExploration(ctx, { characterId, zoneId, position, health: 100 })).toBe(
            true,
          );
        } else if (o.kind === 'talk') {
          expect(spawns.some((s) => s.refId === o.npcId)).toBe(true);
          await recordNpcTalk(ctx, characterId, o.npcId);
        } else {
          // Hide jobs use the fresh wildlife kill above instead of a deposit.
          if (o.itemTemplateId === 'material.world.field_hide') continue;
          const nodeId = spawns.find(
            (s) => s.kind === 'resource_node' && s.refId === o.itemTemplateId,
          )!.id;
          await harvestResource(ctx, { ...p, nodeId });
        }
      }
      expect((await log()).find((v) => v.questId === q.id)?.state, q.id).toBe('ready_to_turn_in');
      const submit = { ...request, npcId: q.turnInNpcId ?? request.npcId };
      const reward = await turnInQuest(ctx, submit);
      expect(reward.xpGained).toBe(q.rewards.xp);
      await expectCode(turnInQuest(ctx, submit), 'QUEST_ALREADY_COMPLETED');
      if (q.repeatable) await expectCode(acceptQuest(ctx, request), 'QUEST_ALREADY_COMPLETED');
    }
  }
  const summary = await ctx.db.execute(
    sql`select count(*)::int n from currency_ledger where owner_character_id=${characterId} and reason='quest_reward'`,
  );
  expect(summary.rows[0]).toMatchObject({ n: 69 });
  expect((await log()).filter((q) => q.state === 'completed')).toHaveLength(70);
  const shop = {
    ...p,
    requestId: uuidv7(),
    npcId: 'npc.world.veiled_spires.merchant',
    offerId: 'service.bell.veiled_spires.weapon.bow.hunting_bow',
  };
  expect((await exchangeAtNpc(ctx, shop)).items[0]!.template.id).toBe('weapon.bow.hunting_bow');
  expect((await exchangeAtNpc(ctx, shop)).duplicate).toBe(true);
}, 45000);
