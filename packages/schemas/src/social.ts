import { z } from 'zod';
import { TimestampSchema, UuidSchema } from './common';
import { CharacterNameSchema } from './character';

export const PartySchema = z.object({
  id: UuidSchema,
  leaderCharacterId: UuidSchema,
  memberCharacterIds: z.array(UuidSchema).max(5),
  lootRule: z.literal('round_robin'),
});
export type Party = z.infer<typeof PartySchema>;

export const ChatChannelKindSchema = z.enum([
  'say',
  'zone',
  'party',
  'guild',
  'trade',
  'whisper',
  'system',
]);
export type ChatChannelKind = z.infer<typeof ChatChannelKindSchema>;

export const ChatChannelSchema = z.object({
  id: z.string().max(64),
  kind: ChatChannelKindSchema,
  name: z.string().max(64),
});
export type ChatChannel = z.infer<typeof ChatChannelSchema>;

// Chat is plain single-line text. Reject controls and visual direction overrides.
export const ChatMessageTextSchema = z
  .string()
  .trim()
  .min(1)
  .max(500)
  .regex(/^[^\p{Cc}\u2028-\u202E\u2066-\u2069]+$/u);
export const GuildNameSchema = z
  .string()
  .trim()
  .min(3)
  .max(32)
  .regex(/^[A-Za-z][A-Za-z '-]*$/);
export const FriendshipSchema = z.object({
  id: UuidSchema,
  name: CharacterNameSchema,
  status: z.enum(['pending_outgoing', 'pending_incoming', 'accepted']),
});
export type Friendship = z.infer<typeof FriendshipSchema>;

export const GuildRankSchema = z.enum(['leader', 'member', 'invited']);
export const GuildSchema = z.object({
  id: UuidSchema,
  name: GuildNameSchema,
  leaderCharacterId: UuidSchema,
  roster: z
    .array(z.object({ id: UuidSchema, name: CharacterNameSchema, rank: GuildRankSchema }))
    .max(50),
});
export type Guild = z.infer<typeof GuildSchema>;

export const DirectMessageSchema = z.object({
  id: UuidSchema,
  author: CharacterNameSchema,
  body: ChatMessageTextSchema,
  sentAt: TimestampSchema,
});
export type DirectMessage = z.infer<typeof DirectMessageSchema>;

export const SocialViewSchema = z.object({
  contacts: z.array(FriendshipSchema).max(100),
  blocked: z.array(z.object({ heroId: UuidSchema, name: CharacterNameSchema })).max(200),
  guild: GuildSchema.nullable(),
  invitations: z.array(z.object({ id: UuidSchema, name: GuildNameSchema })).max(10),
  thread: UuidSchema.nullable(),
  messages: z.array(DirectMessageSchema).max(50),
});
export type SocialView = z.infer<typeof SocialViewSchema>;

// The authenticated account is always derived from the session. Guild operations carry
// the specific guild ID to protect against stale browser windows after a membership change.
export const SocialCommandSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('request'), name: CharacterNameSchema }),
  z.strictObject({ kind: z.literal('block'), name: CharacterNameSchema }),
  z.strictObject({ kind: z.literal('unblock'), heroId: UuidSchema }),
  z.strictObject({ kind: z.enum(['accept', 'remove']), friendshipId: UuidSchema }),
  z.strictObject({ kind: z.literal('create'), name: GuildNameSchema }),
  z.strictObject({ kind: z.literal('invite'), guildId: UuidSchema, name: CharacterNameSchema }),
  z.strictObject({ kind: z.enum(['join', 'decline', 'leave', 'disband']), guildId: UuidSchema }),
  z.strictObject({ kind: z.enum(['kick', 'transfer']), guildId: UuidSchema, targetId: UuidSchema }),
  z.strictObject({
    kind: z.literal('whisper'),
    friendshipId: UuidSchema,
    body: ChatMessageTextSchema,
  }),
  z.strictObject({
    kind: z.literal('guildChat'),
    guildId: UuidSchema,
    body: ChatMessageTextSchema,
  }),
]);
export type SocialCommand = z.infer<typeof SocialCommandSchema>;
