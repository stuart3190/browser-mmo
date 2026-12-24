import { expect, it } from 'vitest';
import { BELL_WINDOW_MS, bellsRinging } from '@mmo/game-data';
import { uuidv7 } from '@mmo/shared';
import { recordKill, processKillEvent } from '../src/index';
import { makePlayer, setupContext } from './helpers';
const ctx = setupContext();
it('uses the original death window for the guardian bonus after delayed settlement', async () => {
  const enemyId = 'enemy.bell.amber_coast';
  const window = [0, 1, 2, 3].find((w) => bellsRinging(enemyId, w * BELL_WINDOW_MS))!;
  const pay = async (time: number) => {
    const p = await makePlayer(ctx);
    const killId = uuidv7();
    await recordKill(ctx.db, {
      killId,
      characterId: p.characterId,
      zoneId: 'zone.aurelian.amber_coast',
      enemyId,
      spawnPointId: 'spawn.guardian',
      groupId: null,
      diedAt: new Date(time),
      respawnAt: new Date(time + 60000),
    });
    const settlement = await processKillEvent(ctx, killId);
    if (settlement.status !== 'rewarded') throw Error('Guardian payout ' + settlement.status);
    expect((await processKillEvent(ctx, killId)).status).not.toBe('rewarded');
    return settlement.reward.xpGained;
  };
  const normal = await pay((window + 1) * BELL_WINDOW_MS);
  expect(normal).toBeGreaterThan(0);
  expect(await pay((window + 1) * BELL_WINDOW_MS - 1)).toBe(Math.floor(normal * 1.5));
});
