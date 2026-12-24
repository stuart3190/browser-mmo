import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { socialCommand, socialView } from '@mmo/domain';
import { SocialCommandSchema, UuidSchema } from '@mmo/schemas';
import { RateLimit } from '@mmo/server-kit';
import { DomainError, ErrorCode } from '@mmo/shared';
import type { AppDeps } from '../app';
import { parse, requireSession } from '../http';

const params = z.object({ characterId: UuidSchema });
const viewQuery = z.strictObject({ thread: UuidSchema.optional() });

export const socialRoutes =
  (deps: AppDeps): FastifyPluginAsync =>
  async (app) => {
    const mutations = new RateLimit(8, 1);
    const invitations = new RateLimit(5, 0.1);
    app.get('/characters/:characterId/social', async (req, reply) => {
      const accountId = requireSession(req).account.id;
      const { characterId } = parse(params, req.params);
      const { thread } = parse(viewQuery, req.query);
      reply.header('cache-control', 'private, no-store');
      return socialView(deps.ctx, { accountId, characterId }, thread);
    });
    app.post('/characters/:characterId/social', async (req, reply) => {
      const accountId = requireSession(req).account.id;
      const { characterId } = parse(params, req.params);
      const command = parse(SocialCommandSchema, req.body);
      const invite = command.kind === 'request' || command.kind === 'invite';
      if (!mutations.take(accountId) || (invite && !invitations.take(accountId)))
        throw new DomainError(ErrorCode.RATE_LIMITED, 'Slow down and try again shortly.');
      await socialCommand(deps.ctx, { accountId, characterId }, command);
      return reply.status(204).send();
    });
  };
