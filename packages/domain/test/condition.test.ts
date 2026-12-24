import { expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { schema } from '@mmo/db';
import { uuidv7 } from '@mmo/shared';
import {
  awardKill,
  getCombatProfile,
  getBalances,
  repairAtNpc,
  moveItem,
  grantItemInTx,
  inTransaction,
  setItemFlags,
  createListing,
  browseListings,
  buyListing,
} from '../src/index';
import { expectCode, makePlayer, setupContext } from './helpers';
const ctx = setupContext();
const sword = 'weapon.sword.iron_longsword';
async function give(p: Awaited<ReturnType<typeof makePlayer>>) {
  return (
    await inTransaction(ctx, (tx) =>
      grantItemInTx(tx, ctx, { ...p, templateId: sword, quantity: 1, method: 'system', actor: p }),
    )
  ).created;
}
it('settles wear once per victory, removes broken weapon stats and repairs at one exact price', async () => {
  const p = await makePlayer(ctx);
  const other = await makePlayer(ctx);
  const item = await give(p);
  const bare = await getCombatProfile(ctx.db, ctx, p.characterId);
  await moveItem(ctx, {
    ...p,
    request: {
      itemInstanceId: item.id,
      expectedVersion: item.version,
      to: { kind: 'equipped', slotId: 'main_hand' },
    },
  });
  expect((await getCombatProfile(ctx.db, ctx, p.characterId)).weapon.templateId).toBe(sword);
  const table = schema.itemInstances;
  const [gear] = await ctx.db
    .update(table)
    .set({ durabilityCurrent: 1 })
    .where(eq(table.id, item.id))
    .returning();
  const event = {
    characterId: p.characterId,
    killId: uuidv7(),
    enemyId: 'enemy.greenvale.grey_wolf',
    zoneId: 'zone.greenvale.meadows',
  };
  const kills = await Promise.allSettled([awardKill(ctx, event), awardKill(ctx, event)]);
  expect(kills.filter((k) => k.status === 'fulfilled')).toHaveLength(1);
  const broken = await getCombatProfile(ctx.db, ctx, p.characterId);
  expect(broken.weapon.templateId).toBeNull();
  expect(broken.stats).toEqual(bare.stats);
  const input = {
    ...p,
    itemId: item.id,
    npcId: 'npc.world.greenvale_marches.merchant',
    expectedVersion: gear!.version + 1,
    requestId: uuidv7(),
  };
  await expectCode(repairAtNpc(ctx, { ...input, npcId: 'wrong' }), 'WRONG_NPC');
  await expectCode(repairAtNpc(ctx, { ...input, ...other }), 'FORBIDDEN');
  await expectCode(repairAtNpc(ctx, { ...input, expectedVersion: gear!.version }), 'CONFLICT');
  const balance = async () =>
    (await getBalances(ctx.db, p.accountId, p.characterId)).find((b) => b.currencyId === 'gold')!
      .amount;
  const before = await balance();
  const repairs = await Promise.all(Array.from({ length: 5 }, () => repairAtNpc(ctx, input)));
  expect(repairs.filter((r) => !r.duplicate)).toHaveLength(1);
  expect(await balance()).toBe(before - 80);
  expect((await getCombatProfile(ctx.db, ctx, p.characterId)).weapon.templateId).toBe(sword);
  expect((await ctx.db.select().from(table).where(eq(table.id, item.id)))[0]).toMatchObject({
    durabilityCurrent: 80,
    version: gear!.version + 2,
  });
});
it('protects a named offer from discovery, theft, escrow flag changes, stale prices and concurrent buyers', async () => {
  const seller = await makePlayer(ctx),
    buyer = await makePlayer(ctx),
    third = await makePlayer(ctx);
  const item = await give(seller);
  const [player] = await ctx.db
    .select()
    .from(schema.characters)
    .where(eq(schema.characters.id, buyer.characterId));
  const send = {
    actor: seller,
    recipientName: player!.name.toUpperCase(),
    price: 80,
    itemInstanceId: item.id,
    durationHours: 24,
    expectedVersion: item.version,
  };
  await expectCode(createListing(ctx, { ...send, expectedVersion: item.version + 1 }), 'CONFLICT');
  const listing = await createListing(ctx, send);
  expect((await browseListings(ctx.db, ctx.now(), {})).some((l) => l.id === listing.id)).toBe(
    false,
  );
  await expectCode(
    browseListings(ctx.db, ctx.now(), { inbox: { ...buyer, accountId: third.accountId } }),
    'NOT_FOUND',
  );
  expect((await browseListings(ctx.db, ctx.now(), { inbox: buyer }))[0]).toMatchObject({
    id: listing.id,
    condition: { current: 80, max: 80 },
  });
  expect(
    (await browseListings(ctx.db, ctx.now(), { outboxAccountId: seller.accountId }))[0]
      ?.recipientName,
  ).toBe(player!.name);
  await expectCode(
    setItemFlags(ctx, { accountId: seller.accountId, itemInstanceId: item.id, locked: true }),
    'ITEM_NOT_IN_EXPECTED_LOCATION',
  );
  const accept = { actor: buyer, listingId: listing.id, expectedPrice: 80 };
  await expectCode(buyListing(ctx, { ...accept, actor: third }), 'FORBIDDEN');
  await expectCode(buyListing(ctx, { ...accept, expectedPrice: 1 }), 'CONFLICT');
  const results = await Promise.allSettled(
    Array.from({ length: 4 }, () => buyListing(ctx, accept)),
  );
  expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  const [moved] = await ctx.db
    .select()
    .from(schema.itemInstances)
    .where(eq(schema.itemInstances.id, item.id));
  expect(moved).toMatchObject({ ownerCharacterId: buyer.characterId, locationKind: 'container' });
  expect(await browseListings(ctx.db, ctx.now(), { inbox: buyer })).toEqual([]);
});
