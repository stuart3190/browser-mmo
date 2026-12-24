import { describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { characters } from '@mmo/db';
import { SocialViewSchema } from '@mmo/schemas';
import { socialCommand, socialView } from '../src';
import { addCharacter, expectCode, makePlayer, setupContext } from './helpers';
import type { TestPlayer } from './helpers';

const ctx = setupContext();
async function nameOf(actor: TestPlayer) {
  const [c] = await ctx.db
    .select({ name: characters.name })
    .from(characters)
    .where(eq(characters.id, actor.characterId));
  return c!.name;
}
async function pair(a: TestPlayer, b: TestPlayer) {
  await socialCommand(ctx, a, { kind: 'request', name: await nameOf(b) });
  const id = (await socialView(ctx, b)).contacts[0]!.id;
  await socialCommand(ctx, b, { kind: 'accept', friendshipId: id });
  return id;
}

describe('Social authority', () => {
  it('protects character ownership, rejects self-invites and resolves opposite requests only once', async () => {
    const a = await makePlayer(ctx),
      b = await makePlayer(ctx);
    const name = await nameOf(b);
    const forged = { ...a, characterId: b.characterId };
    await expectCode(socialView(ctx, forged), 'NOT_FOUND');
    await expectCode(socialCommand(ctx, forged, { kind: 'create', name: 'Gulls' }), 'NOT_FOUND');
    await expectCode(socialCommand(ctx, b, { kind: 'request', name }), 'CONFLICT');
    const commands = await Promise.allSettled([
      socialCommand(ctx, a, { kind: 'request', name: name.toLowerCase() }),
      socialCommand(ctx, b, { kind: 'request', name: await nameOf(a) }),
    ]);
    expect(commands.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect((await socialView(ctx, a)).contacts).toHaveLength(1);
    expect((await socialView(ctx, b)).contacts).toHaveLength(1);
  });
  it('gates DMs by accepted account friendship, including alts, removal and fresh invitations', async () => {
    const a = await makePlayer(ctx),
      b = await makePlayer(ctx),
      c = await makePlayer(ctx);
    await socialCommand(ctx, a, { kind: 'request', name: await nameOf(b) });
    const link = (await socialView(ctx, b)).contacts[0]!;
    expect(link.status).toBe('pending_incoming');
    const friendshipId = link.id;
    const msg = { kind: 'whisper', body: '  Meet at the ford.  ', friendshipId } as const;
    await expectCode(socialCommand(ctx, a, msg), 'FORBIDDEN');
    await expectCode(socialCommand(ctx, a, { kind: 'accept', friendshipId }), 'FORBIDDEN');
    await expectCode(socialCommand(ctx, c, { kind: 'remove', friendshipId }), 'FORBIDDEN');
    await socialCommand(ctx, b, { kind: 'accept', friendshipId });
    await socialCommand(ctx, a, msg);
    await expectCode(socialCommand(ctx, c, msg), 'FORBIDDEN');
    expect((await socialView(ctx, c, friendshipId)).messages).toEqual([]);
    const alt = { ...b, characterId: await addCharacter(ctx, b.accountId) };
    const inbox = SocialViewSchema.parse(await socialView(ctx, alt, friendshipId));
    expect(inbox.messages).toMatchObject([{ author: await nameOf(a), body: 'Meet at the ford.' }]);
    await expectCode(socialCommand(ctx, b, { ...msg, body: 'a\nb' }), 'VALIDATION_FAILED');
    await socialCommand(ctx, alt, { kind: 'remove', friendshipId });
    await expectCode(socialCommand(ctx, a, msg), 'FORBIDDEN');
    const newId = await pair(a, b);
    expect((await socialView(ctx, b, newId)).messages).toEqual([]);
  });
  it('keeps only the latest 50 messages per conversation', async () => {
    const a = await makePlayer(ctx),
      b = await makePlayer(ctx);
    const friendshipId = await pair(a, b);
    for (let i = 0; i < 52; i++)
      await socialCommand(ctx, a, { kind: 'whisper', friendshipId, body: String(i) });
    const view = await socialView(ctx, b, friendshipId);
    expect(view.messages).toHaveLength(50);
    expect(view.messages[0]!.body).toBe('2');
    expect(view.messages.at(-1)!.body).toBe('51');
  });
  it('protects guild history and invitation boundaries, handles transfer, kick, leave and disband', async () => {
    const a = await makePlayer(ctx),
      b = await makePlayer(ctx),
      c = await makePlayer(ctx);
    await socialCommand(ctx, a, { kind: 'create', name: 'Silt Wardens' });
    await expectCode(socialCommand(ctx, c, { kind: 'create', name: 'silt wardens' }), 'CONFLICT');
    const guildId = (await socialView(ctx, a)).guild!.id;
    const msg = { kind: 'guildChat', guildId, body: 'Stand fast' } as const;
    await socialCommand(ctx, a, msg);
    const invite = { kind: 'invite', name: await nameOf(b), guildId } as const;
    await socialCommand(ctx, a, invite);
    const pending = await socialView(ctx, b, guildId);
    expect(pending.guild).toBeNull();
    expect(pending.messages).toEqual([]);
    expect(pending.invitations).toMatchObject([{ id: guildId, name: 'Silt Wardens' }]);
    await expectCode(socialCommand(ctx, b, msg), 'FORBIDDEN');
    await expectCode(socialCommand(ctx, c, { kind: 'join', guildId }), 'FORBIDDEN');
    await socialCommand(ctx, b, { kind: 'decline', guildId });
    await expectCode(socialCommand(ctx, b, { kind: 'join', guildId }), 'FORBIDDEN');
    await socialCommand(ctx, a, invite);
    await socialCommand(ctx, b, { kind: 'join', guildId });
    expect((await socialView(ctx, b, guildId)).messages).toEqual([]);
    await socialCommand(ctx, b, { ...msg, body: 'With you' });
    const joined = SocialViewSchema.parse(await socialView(ctx, b, guildId));
    expect(joined.messages).toMatchObject([{ body: 'With you' }]);
    expect((await socialView(ctx, a, guildId)).messages).toHaveLength(2);
    await expectCode(socialCommand(ctx, b, { kind: 'disband', guildId }), 'FORBIDDEN');
    await expectCode(
      socialCommand(ctx, b, { kind: 'kick', guildId, targetId: a.characterId }),
      'FORBIDDEN',
    );
    await expectCode(
      socialCommand(ctx, b, { kind: 'invite', guildId, name: await nameOf(c) }),
      'FORBIDDEN',
    );
    await expectCode(socialCommand(ctx, a, { kind: 'leave', guildId }), 'CONFLICT');
    await socialCommand(ctx, a, { kind: 'transfer', guildId, targetId: b.characterId });
    await socialCommand(ctx, b, { kind: 'kick', guildId, targetId: a.characterId });
    await expectCode(socialCommand(ctx, a, msg), 'FORBIDDEN');
    expect((await socialView(ctx, a, guildId)).messages).toEqual([]);
    await socialCommand(ctx, b, { kind: 'invite', name: await nameOf(a), guildId });
    await socialCommand(ctx, a, { kind: 'join', guildId });
    expect((await socialView(ctx, a, guildId)).messages).toEqual([]);
    await socialCommand(ctx, a, { kind: 'leave', guildId });
    await socialCommand(ctx, b, { kind: 'disband', guildId });
    expect((await socialView(ctx, b, guildId)).guild).toBeNull();
  });
  it('accepts only one of two simultaneous guild invitations', async () => {
    const a = await makePlayer(ctx),
      b = await makePlayer(ctx),
      c = await makePlayer(ctx);
    const ids = [];
    for (const leader of [a, b]) {
      await socialCommand(ctx, leader, { kind: 'create', name: 'Guard ' + (await nameOf(leader)) });
      const guildId = (await socialView(ctx, leader)).guild!.id;
      ids.push(guildId);
      await socialCommand(ctx, leader, { kind: 'invite', guildId, name: await nameOf(c) });
    }
    const results = await Promise.allSettled(
      ids.map((guildId) => socialCommand(ctx, c, { kind: 'join', guildId })),
    );
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const state = await socialView(ctx, c);
    expect(state.invitations).toHaveLength(0);
    expect(ids).toContain(state.guild?.id);
  });
});

describe('Account blocking', () => {
  it('revokes stale direct and guild invitations across alts, requires the blocker to unblock', async () => {
    const a = await makePlayer(ctx),
      b = await makePlayer(ctx);
    const alt = { ...b, characterId: await addCharacter(ctx, b.accountId) };
    const old = await pair(a, b);
    await socialCommand(ctx, a, { kind: 'whisper', friendshipId: old, body: 'Old news' });
    await socialCommand(ctx, a, { kind: 'create', name: 'Tide Watch' });
    const guildId = (await socialView(ctx, a)).guild!.id;
    const name = await nameOf(a);
    await socialCommand(ctx, a, { kind: 'invite', guildId, name: await nameOf(b) });
    await socialCommand(ctx, alt, { kind: 'block', name });
    const state = SocialViewSchema.parse(await socialView(ctx, b, old));
    expect(state.blocked).toEqual([{ name, heroId: a.characterId }]);
    expect(state.contacts).toEqual([]);
    expect(state.messages).toEqual([]);
    expect(state.invitations).toEqual([]);
    expect((await socialView(ctx, a)).blocked).toEqual([]);
    await expectCode(
      socialCommand(ctx, a, { kind: 'whisper', friendshipId: old, body: 'Ignore block' }),
      'FORBIDDEN',
    );
    await expectCode(socialCommand(ctx, b, { kind: 'join', guildId }), 'FORBIDDEN');
    await expectCode(
      socialCommand(ctx, a, { kind: 'invite', guildId, name: await nameOf(alt) }),
      'FORBIDDEN',
    );
    await expectCode(
      socialCommand(ctx, a, { kind: 'request', name: await nameOf(b) }),
      'FORBIDDEN',
    );
    await expectCode(socialCommand(ctx, b, { kind: 'request', name }), 'FORBIDDEN');
    await expectCode(
      socialCommand(ctx, a, { kind: 'unblock', heroId: a.characterId }),
      'FORBIDDEN',
    );
    await socialCommand(ctx, b, { kind: 'unblock', heroId: a.characterId });
    expect((await socialView(ctx, b)).blocked).toEqual([]);
    const fresh = await pair(a, b);
    expect(fresh).not.toBe(old);
    expect((await socialView(ctx, b, fresh)).messages).toEqual([]);
  });
  it('serialises blocking with new friend requests and honours independent reciprocal blocks', async () => {
    const a = await makePlayer(ctx),
      b = await makePlayer(ctx);
    const aName = await nameOf(a),
      bName = await nameOf(b);
    await expectCode(socialCommand(ctx, a, { kind: 'block', name: aName }), 'CONFLICT');
    const [outcome] = await Promise.allSettled([
      socialCommand(ctx, a, { kind: 'block', name: bName }),
      socialCommand(ctx, b, { kind: 'request', name: aName }),
    ]);
    expect(outcome.status).toBe('fulfilled');
    expect((await socialView(ctx, a)).contacts).toEqual([]);
    await socialCommand(ctx, b, { kind: 'block', name: aName });
    await socialCommand(ctx, a, { kind: 'unblock', heroId: b.characterId });
    await expectCode(socialCommand(ctx, a, { kind: 'request', name: bName }), 'FORBIDDEN');
  });
});
