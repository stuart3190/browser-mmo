import { and, asc, eq, gt } from 'drizzle-orm';
import { schema } from '@mmo/db';
import type { Tx } from '@mmo/db';
import { DomainError, ErrorCode, uuidv7 } from '@mmo/shared';
import { lockItem, requireOwnedCharacter } from './items';
import type { ItemRow } from './items';
import { adjustBalanceInTx, getBalances } from './currency';
import { recordItemHistory } from './history';
import { itemViews } from './mappers';
import type { DomainContext, Actor } from './context';
import { inTransaction } from './tx';

async function changeCondition(
  tx: Tx,
  ctx: DomainContext,
  item: ItemRow,
  current: number,
  actor: Actor,
  correlationId: string,
  reason: 'victory' | 'repair',
) {
  const now = ctx.now();
  const [updated] = await tx
    .update(schema.itemInstances)
    .set({ durabilityCurrent: current, version: item.version + 1, updatedAt: now })
    .where(
      and(eq(schema.itemInstances.id, item.id), eq(schema.itemInstances.version, item.version)),
    )
    .returning();
  if (!updated) throw new DomainError(ErrorCode.CONFLICT, 'Gear has changed');
  await recordItemHistory(tx, [
    {
      itemInstanceId: item.id,
      eventType: 'modified',
      actor,
      correlationId,
      occurredAt: now,
      details: { reason, previous: item.durabilityCurrent, current, version: updated.version },
    },
  ]);
  return updated;
}

/** One point per credited victory. The settlement transaction owns both the character lock
 * and the unique kill receipt. Equipped versions are sampled at settlement, never per tick. */
export async function victoryWear(
  tx: Tx,
  ctx: DomainContext,
  actor: { accountId: string; characterId: string },
  killId: string,
) {
  const t = schema.itemInstances;
  const gear = await tx
    .select()
    .from(t)
    .where(
      and(
        eq(t.locationKind, 'equipped'),
        eq(t.equipCharacterId, actor.characterId),
        gt(t.durabilityCurrent, 0),
        gt(t.durabilityMax, 0),
      ),
    )
    .orderBy(asc(t.id))
    .for('update');
  const changes = [];
  for (const item of gear)
    changes.push(
      await changeCondition(tx, ctx, item, item.durabilityCurrent! - 1, actor, killId, 'victory'),
    );
  return itemViews(tx, ctx.gameData, changes);
}

/** Only reachable via the owning zone's validated out-of-combat vendor interaction. */
export async function repairAtNpc(
  ctx: DomainContext,
  input: {
    accountId: string;
    characterId: string;
    itemId: string;
    npcId: string;
    expectedVersion: number;
    requestId: string;
  },
) {
  if (!ctx.gameData.raw.serviceOffers?.some((o) => o.npcId === input.npcId && o.kind === 'buy'))
    throw new DomainError(ErrorCode.WRONG_NPC, 'This person cannot repair equipment');
  const operation = 'repair:' + input.itemId + ':' + input.expectedVersion;
  return inTransaction(ctx, async (tx) => {
    const p = await requireOwnedCharacter(tx, input.accountId, input.characterId);
    await tx
      .select({ id: schema.characters.id })
      .from(schema.characters)
      .where(eq(schema.characters.id, p.id))
      .for('update');
    const [receipt] = await tx
      .select()
      .from(schema.serviceReceipts)
      .where(
        and(
          eq(schema.serviceReceipts.characterId, p.id),
          eq(schema.serviceReceipts.requestId, input.requestId),
        ),
      );
    if (receipt) {
      if (receipt.offerId !== operation)
        throw new DomainError(ErrorCode.CONFLICT, 'Request already used');
      return { items: [], balances: await getBalances(tx, input.accountId, p.id), duplicate: true };
    }
    const item = await lockItem(tx, input.itemId);
    if (
      item.ownerAccountId !== input.accountId ||
      item.ownerCharacterId !== p.id ||
      item.equipCharacterId !== p.id ||
      item.locationKind !== 'equipped'
    )
      throw new DomainError(ErrorCode.FORBIDDEN, 'Equip your own item before repairing it');
    if (item.version !== input.expectedVersion)
      throw new DomainError(ErrorCode.CONFLICT, 'Condition changed. Check the new repair price.');
    if (
      item.durabilityCurrent === null ||
      !item.durabilityMax ||
      item.durabilityCurrent >= item.durabilityMax
    )
      throw new DomainError(ErrorCode.CONFLICT, 'No repairs needed');
    const correlationId = uuidv7();
    const cost = item.durabilityMax - item.durabilityCurrent;
    await adjustBalanceInTx(tx, ctx, {
      accountId: p.accountId,
      characterId: p.id,
      currencyId: 'gold',
      delta: -cost,
      reason: 'vendor',
      correlationId,
    });
    const updated = await changeCondition(
      tx,
      ctx,
      item,
      item.durabilityMax,
      input,
      correlationId,
      'repair',
    );
    await tx
      .insert(schema.serviceReceipts)
      .values({ characterId: p.id, requestId: input.requestId, offerId: operation });
    return {
      items: await itemViews(tx, ctx.gameData, [updated]),
      balances: await getBalances(tx, input.accountId, p.id),
      duplicate: false,
    };
  });
}
