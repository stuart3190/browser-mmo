import { and, count, desc, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import {
  accounts,
  characters,
  friendships,
  guilds,
  guildMembers,
  socialMessages,
  socialBlocks,
  CHANGE_CHANNEL,
} from '@mmo/db';
import type { Tx, DbOrTx } from '@mmo/db';
import { SocialCommandSchema } from '@mmo/schemas';
import type { SocialCommand, SocialView } from '@mmo/schemas';
import { DomainError, ErrorCode, uuidv7 } from '@mmo/shared';
import type { DomainContext } from './context';
import { requireOwnedCharacter } from './items';
import { inTransaction } from './tx';

type Actor = { accountId: string; characterId: string };
const participatesIn = (id: string) => or(eq(friendships.source, id), eq(friendships.target, id));
const unavailable = () =>
  new DomainError(ErrorCode.FORBIDDEN, 'This conversation or invitation is unavailable.');
const conflict = (message: string) => new DomainError(ErrorCode.CONFLICT, message);
const roster = (tx: Tx, guildId: string) =>
  tx
    .select({
      id: characters.id,
      name: characters.name,
      accountId: characters.accountId,
      joinedAt: guildMembers.joinedAt,
    })
    .from(guildMembers)
    .innerJoin(characters, eq(characters.id, guildMembers.characterId))
    .where(eq(guildMembers.guildId, guildId))
    .orderBy(characters.name);

// A single MVCC snapshot protects the join boundary even on a leave/rejoin race.
// This API never returns other players' account IDs or arbitrary character lists.
export async function socialView(
  ctx: DomainContext,
  actor: Actor,
  thread?: string,
): Promise<SocialView> {
  const { accountId, characterId } = actor;
  return inTransaction(ctx, async (tx) => {
    await tx.execute(sql`set transaction isolation level repeatable read, read only`);
    await requireOwnedCharacter(tx, accountId, characterId);
    const contacts = await tx
      .select({
        id: friendships.id,
        name: characters.name,
        accepted: friendships.accepted,
        source: friendships.source,
      })
      .from(friendships)
      .innerJoin(
        characters,
        sql`${characters.id}=case when ${friendships.source}=${accountId} then ${friendships.targetHero} else ${friendships.sourceHero} end`,
      )
      .where(participatesIn(accountId))
      .orderBy(characters.name);
    const links = await tx
      .select({
        id: guilds.id,
        name: guilds.name,
        leader: guilds.leader,
        joinedAt: guildMembers.joinedAt,
      })
      .from(guildMembers)
      .innerJoin(guilds, eq(guilds.id, guildMembers.guildId))
      .where(eq(guildMembers.characterId, characterId))
      .orderBy(guilds.name);
    const myGuild = links.find((l) => l.joinedAt);
    const blocked = await tx
      .select({ heroId: socialBlocks.hero, name: characters.name })
      .from(socialBlocks)
      .innerJoin(characters, eq(characters.id, socialBlocks.hero))
      .where(eq(socialBlocks.owner, accountId))
      .orderBy(characters.name);
    const data: SocialView = {
      blocked,
      contacts: contacts.map((c) => ({
        id: c.id,
        name: c.name,
        status: c.accepted
          ? 'accepted'
          : c.source === accountId
            ? 'pending_outgoing'
            : 'pending_incoming',
      })),
      invitations: links.filter((l) => !l.joinedAt).map(({ id, name }) => ({ id, name })),
      guild: null,
      thread: null,
      messages: [],
    };
    if (myGuild) {
      const members = await roster(tx, myGuild.id);
      data.guild = {
        id: myGuild.id,
        name: myGuild.name,
        leaderCharacterId: myGuild.leader,
        roster: members
          .filter((m) => m.joinedAt || myGuild.leader === characterId)
          .map((m) => ({
            id: m.id,
            name: m.name,
            rank: m.id === myGuild.leader ? 'leader' : m.joinedAt ? 'member' : 'invited',
          })),
      };
    }
    if (!thread) return data;
    const scope =
      myGuild && myGuild.id === thread
        ? and(
            eq(socialMessages.guildId, thread),
            sql`${socialMessages.createdAt} >= (select joined_at from guild_members where guild_id = ${thread} and character_id = ${characterId})`,
          )
        : contacts.some((c) => c.accepted && c.id === thread)
          ? eq(socialMessages.friendshipId, thread)
          : undefined;
    if (!scope) return data;
    const rows = await tx
      .select({
        id: socialMessages.id,
        author: characters.name,
        body: socialMessages.body,
        time: socialMessages.createdAt,
      })
      .from(socialMessages)
      .innerJoin(characters, eq(characters.id, socialMessages.author))
      .where(scope)
      .orderBy(desc(socialMessages.createdAt), desc(socialMessages.id))
      .limit(50);
    data.thread = thread;
    data.messages = rows.reverse().map(({ time, ...m }) => ({ ...m, sentAt: time.toISOString() }));
    return data;
  });
}

async function lookup(tx: Tx, name: string) {
  const [other] = await tx
    .select({ id: characters.id, accountId: characters.accountId })
    .from(characters)
    .innerJoin(accounts, eq(accounts.id, characters.accountId))
    .where(
      and(
        sql`lower(${characters.name})=lower(${name})`,
        isNull(characters.deletedAt),
        eq(accounts.status, 'active'),
      ),
    );
  if (!other) throw new DomainError(ErrorCode.NOT_FOUND, 'No adventurer by that name.');
  return other;
}

// An invalidation only. Subscribers must read through the authenticated view.
// A guild change is delivered to the relevant character, friendships to all alts.
async function notify(tx: Tx, targets: { accountId: string; id?: string }[]) {
  const events = targets.map((t) =>
    JSON.stringify({ k: 'social', a: t.accountId, c: t.id ?? null }),
  );
  if (events.length)
    await tx.execute(
      sql`select pg_notify(${CHANGE_CHANNEL},payload) from unnest(array[${sql.join(
        events.map((e) => sql`${e}`),
        sql`,`,
      )}]::text[]) as changes(payload)`,
    );
}

async function sendMessage(
  tx: Tx,
  author: string,
  channel: { guildId: string } | { friendshipId: string },
  body: string,
) {
  // Scope lock held by caller. Limit retained messages even if a client keeps sending indefinitely.
  await tx
    .insert(socialMessages)
    .values({ id: uuidv7(), author, ...channel, body, createdAt: sql`clock_timestamp()` });
  const condition =
    'guildId' in channel
      ? eq(socialMessages.guildId, channel.guildId)
      : eq(socialMessages.friendshipId, channel.friendshipId);
  const expired = tx
    .select({ id: socialMessages.id })
    .from(socialMessages)
    .where(condition)
    .orderBy(desc(socialMessages.createdAt), desc(socialMessages.id))
    .offset(50);
  await tx.delete(socialMessages).where(inArray(socialMessages.id, expired));
}

async function requireFreeGuildSlot(tx: Tx, characterId: string) {
  await tx
    .select({ id: characters.id })
    .from(characters)
    .where(eq(characters.id, characterId))
    .for('update');
  const links = await tx
    .select({ joined: guildMembers.joinedAt })
    .from(guildMembers)
    .where(eq(guildMembers.characterId, characterId));
  if (links.some((l) => l.joined)) throw conflict('That adventurer is already in a guild.');
  return links.length;
}

// Friend requests, block changes and guild invitations serialize on both accounts.
// Either direction of a block bars contact. Only the blocker may lift their own block.
async function lockPair(tx: Tx, a: string, b: string) {
  await tx
    .select({ id: accounts.id })
    .from(accounts)
    .where(inArray(accounts.id, [a, b]))
    .orderBy(accounts.id)
    .for('update');
}
export async function canSendInvitation(db: DbOrTx, a: string, b: string) {
  const [block] = await db
    .select({ id: socialBlocks.owner })
    .from(socialBlocks)
    .where(
      or(
        and(eq(socialBlocks.owner, a), eq(socialBlocks.target, b)),
        and(eq(socialBlocks.owner, b), eq(socialBlocks.target, a)),
      ),
    )
    .limit(1);
  return !block;
}
async function checkInvite(tx: Tx, a: string, b: string) {
  await lockPair(tx, a, b);
  if (!(await canSendInvitation(tx, a, b))) throw unavailable();
}

async function blockContact(tx: Tx, accountId: string, name: string) {
  const other = await lookup(tx, name);
  if (other.accountId === accountId) throw conflict('You cannot block your own character.');
  await lockPair(tx, accountId, other.accountId);
  const [total] = await tx
    .select({ n: count() })
    .from(socialBlocks)
    .where(eq(socialBlocks.owner, accountId));
  if (total && total.n >= 200) throw conflict('Your blocked list is full.');
  const [added] = await tx
    .insert(socialBlocks)
    .values({ owner: accountId, target: other.accountId, hero: other.id })
    .onConflictDoNothing()
    .returning({ hero: socialBlocks.hero });
  if (!added) throw conflict('That adventurer is already blocked.');
  // Deleting the link also erases its private messages. Existing IDs cannot
  // reactivate after an unblock. Membership in shared guilds remains intact.
  const removed = await tx
    .delete(friendships)
    .where(and(participatesIn(accountId), participatesIn(other.accountId)))
    .returning({ id: friendships.id });
  const revoked =
    await tx.execute(sql`delete from guild_members m using guilds g, characters leader, characters recipient
   where m.joined_at is null and g.id=m.guild_id and g.leader=leader.id and m.character_id=recipient.id
   and ((leader.account_id=${accountId} and recipient.account_id=${other.accountId})
     or (leader.account_id=${other.accountId} and recipient.account_id=${accountId})) returning m.character_id`);
  const targets = [{ accountId }];
  if (removed.length || revoked.rows.length) targets.push({ accountId: other.accountId });
  await notify(tx, targets);
}

export async function socialCommand(
  ctx: DomainContext,
  actor: Actor,
  command: SocialCommand,
): Promise<void> {
  const valid = SocialCommandSchema.safeParse(command);
  if (!valid.success)
    throw new DomainError(ErrorCode.VALIDATION_FAILED, 'Check the name or message.');
  const cmd = valid.data;
  const { accountId, characterId } = actor;
  return inTransaction(ctx, async (tx) => {
    await requireOwnedCharacter(tx, accountId, characterId);
    if (cmd.kind === 'block') return blockContact(tx, accountId, cmd.name);
    if (cmd.kind === 'unblock') {
      const [changed] = await tx
        .delete(socialBlocks)
        .where(and(eq(socialBlocks.owner, accountId), eq(socialBlocks.hero, cmd.heroId)))
        .returning({ id: socialBlocks.hero });
      if (!changed) throw unavailable();
      await notify(tx, [{ accountId }]);
      return;
    }
    if (cmd.kind === 'request') {
      const other = await lookup(tx, cmd.name);
      if (other.accountId === accountId) throw conflict('You cannot add your own character.');
      const pair = [accountId, other.accountId];
      await checkInvite(tx, accountId, other.accountId);
      for (const id of pair) {
        const [n] = await tx.select({ n: count() }).from(friendships).where(participatesIn(id));
        if (n && n.n >= 100) throw conflict('A friends list is full.');
      }
      const [created] = await tx
        .insert(friendships)
        .values({
          id: uuidv7(),
          source: accountId,
          target: other.accountId,
          sourceHero: characterId,
          targetHero: other.id,
        })
        .onConflictDoNothing()
        .returning({ id: friendships.id });
      if (!created) throw conflict('Already on your list. Check pending invitations.');
      await notify(
        tx,
        pair.map((id) => ({ accountId: id })),
      );
      return;
    }
    if ('friendshipId' in cmd) {
      const [link] = await tx
        .select()
        .from(friendships)
        .where(and(eq(friendships.id, cmd.friendshipId), participatesIn(accountId)))
        .for('update');
      if (!link) throw unavailable();
      if (cmd.kind === 'whisper') {
        if (!link.accepted) throw unavailable();
        await sendMessage(tx, characterId, { friendshipId: link.id }, cmd.body);
      } else if (cmd.kind === 'accept') {
        if (link.target !== accountId || link.accepted) throw unavailable();
        await tx.update(friendships).set({ accepted: true }).where(eq(friendships.id, link.id));
      } else {
        await tx.delete(friendships).where(eq(friendships.id, link.id));
      }
      await notify(tx, [{ accountId: link.source }, { accountId: link.target }]);
      return;
    }
    if (cmd.kind === 'create') {
      await requireFreeGuildSlot(tx, characterId);
      const id = uuidv7();
      const [created] = await tx
        .insert(guilds)
        .values({ id, name: cmd.name, leader: characterId })
        .onConflictDoNothing()
        .returning({ id: guilds.id });
      if (!created) throw conflict('That guild name is taken.');
      await tx
        .insert(guildMembers)
        .values({ guildId: id, characterId, joinedAt: sql`clock_timestamp()` });
      await tx
        .delete(guildMembers)
        .where(and(eq(guildMembers.characterId, characterId), isNull(guildMembers.joinedAt)));
      return;
    }
    const { guildId } = cmd;
    const [guild] = await tx.select().from(guilds).where(eq(guilds.id, guildId)).for('update');
    if (!guild) throw unavailable();
    const members = await roster(tx, guildId);
    const self = members.find((m) => m.id === characterId);
    if (!self) throw unavailable();
    const active = members.filter((m) => m.joinedAt);
    const membership = (id: string) =>
      and(eq(guildMembers.guildId, guildId), eq(guildMembers.characterId, id));
    if (cmd.kind === 'decline' || cmd.kind === 'join') {
      if (self.joinedAt) throw unavailable();
      if (cmd.kind === 'decline') {
        await tx.delete(guildMembers).where(membership(characterId));
      } else {
        const leader = members.find((m) => m.id === guild.leader);
        if (!leader) throw unavailable();
        await checkInvite(tx, accountId, leader.accountId);
        await requireFreeGuildSlot(tx, characterId);
        const [joined] = await tx
          .update(guildMembers)
          .set({ joinedAt: sql`clock_timestamp()` })
          .where(and(membership(characterId), isNull(guildMembers.joinedAt)))
          .returning({ id: guildMembers.characterId });
        if (!joined) throw unavailable();
        await tx
          .delete(guildMembers)
          .where(and(eq(guildMembers.characterId, characterId), isNull(guildMembers.joinedAt)));
      }
      await notify(tx, [...active, self]);
      return;
    }
    if (!self.joinedAt) throw unavailable();
    if (cmd.kind === 'guildChat') {
      await sendMessage(tx, characterId, { guildId }, cmd.body);
    } else if (cmd.kind === 'leave') {
      if (guild.leader === characterId) throw conflict('Pass leadership on or disband first.');
      await tx.delete(guildMembers).where(membership(characterId));
    } else {
      if (guild.leader !== characterId) throw unavailable();
      if (cmd.kind === 'invite') {
        if (members.length >= 50) throw conflict('Your guild has 50 members or pending invites.');
        const other = await lookup(tx, cmd.name);
        if (other.accountId === accountId) throw conflict('You cannot invite your own character.');
        await checkInvite(tx, accountId, other.accountId);
        if ((await requireFreeGuildSlot(tx, other.id)) >= 10)
          throw conflict('Too many outstanding invitations.');
        const [created] = await tx
          .insert(guildMembers)
          .values({ guildId, characterId: other.id })
          .onConflictDoNothing()
          .returning({ id: guildMembers.characterId });
        if (!created) throw conflict('Already invited.');
        await notify(tx, [other, self]);
        return;
      }
      if (cmd.kind === 'disband') {
        await tx.delete(guilds).where(eq(guilds.id, guildId));
        await notify(tx, members);
        return;
      }
      if (cmd.kind === 'kick' || cmd.kind === 'transfer') {
        const other = members.find((m) => m.id === cmd.targetId);
        if (!other || other.id === characterId) throw unavailable();
        if (cmd.kind === 'transfer') {
          if (!other.joinedAt) throw unavailable();
          await tx.update(guilds).set({ leader: other.id }).where(eq(guilds.id, guildId));
        } else {
          await tx.delete(guildMembers).where(membership(other.id));
          if (!other.joinedAt) await notify(tx, [other]);
        }
      }
    }
    await notify(tx, active);
  });
}
