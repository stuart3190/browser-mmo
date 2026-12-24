import { remedyStatus } from './remedy-state';
import type { RealtimeClient } from '@mmo/networking';
import type { GameState } from './game-state';

/**
 * NPC / quest intents. The client only asks: the server checks the NPC, range, quest state and
 * objectives, then answers with npc.dialogue, quest.log, quest.completed or an error.
 */
export class QuestActions {
  constructor(
    private readonly net: RealtimeClient,
    private readonly state: GameState,
  ) {}

  talk(entityId: string): void {
    this.net.send('npc.interact', { entityId });
  }

  accept(questId: string): void {
    const d = this.state.dialogue;
    if (d) this.net.send('quest.accept', { entityId: d.entityId, questId });
  }

  abandon(questId: string, acceptedAt: string): void {
    this.net.send('quest.abandon', { questId, acceptedAt });
  }

  turnIn(questId: string): void {
    const d = this.state.dialogue;
    if (d) this.net.send('quest.turn_in', { entityId: d.entityId, questId });
  }

  service(offerId: string): void {
    const d = this.state.dialogue;
    if (d)
      this.net.send('npc.service', {
        entityId: d.entityId,
        offerId,
        requestId: crypto.randomUUID(),
      });
  }

  sell(itemId: string, expectedVersion: number): void {
    const d = this.state.dialogue;
    if (d)
      this.net.send('npc.sell', {
        entityId: d.entityId,
        itemId,
        expectedVersion,
        requestId: crypto.randomUUID(),
      });
  }
  repair(itemId: string, expectedVersion: number): void {
    const d = this.state.dialogue;
    if (d)
      this.net.send('npc.repair', {
        entityId: d.entityId,
        itemId,
        expectedVersion,
        requestId: crypto.randomUUID(),
      });
  }
  inspectSystems(): void {
    this.net.send('systems.inspect', {});
  }
  dungeon(action: 'enter' | 'exit' | 'reset'): void {
    this.net.send('dungeon.command', { action });
  }
  finishCraft(jobId: string): void {
    this.net.send('craft.finish', { jobId });
  }
  useRemedy(itemId?: string): void {
    const { item, reason } = remedyStatus(this.state, itemId);
    if (reason || !item) {
      this.state.toast(reason ?? 'No carried remedy');
      return;
    }
    const seq = this.net.send('consumable.use', {
      itemId: item.instance.id,
      requestId: crypto.randomUUID(),
    });
    this.state.update((s) => (s.remedyPendingSeq = seq));
  }
  closeDialogue(): void {
    this.state.update((s) => (s.dialogue = null));
  }
}
