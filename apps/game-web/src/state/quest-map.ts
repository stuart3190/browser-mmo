import type { GameData } from '@mmo/game-data';
import type { QuestDefinition } from '@mmo/schemas';
import { questGiverZone } from './quest-navigation';

type Stop = { zoneId: string; story: QuestDefinition[]; local: QuestDefinition[] };

/** Chapters follow prerequisites, even when the content packs aren't in play order.
 * Local jobs sit beside the first visit to their region. No implied quest dependency. */
export function questMap(gd: GameData) {
  const all = [...gd.quests.values()].filter((q) => !q.placeholder && q.giverNpcId);
  const linked = new Set(all.flatMap((q) => q.prerequisites));
  const story = all.filter((q) => !q.repeatable && (q.prerequisites.length || linked.has(q.id)));
  const local = all.filter((q) => !story.includes(q));
  const ordered: QuestDefinition[] = [];
  const seen = new Set<string>();
  const visit = (q: QuestDefinition) => {
    if (seen.has(q.id)) return;
    seen.add(q.id);
    for (const id of q.prerequisites) visit(gd.quest(id));
    ordered.push(q);
  };
  story.forEach(visit);
  const stops: Stop[] = [];
  const add = (zoneId: string): Stop => {
    const stop: Stop = { zoneId, story: [], local: [] };
    stops.push(stop);
    return stop;
  };
  for (const q of ordered) {
    const zoneId = questGiverZone(gd, { giverNpcId: q.turnInNpcId ?? q.giverNpcId }) ?? '';
    const previous = stops.at(-1);
    (previous?.zoneId === zoneId ? previous : add(zoneId)).story.push(q);
  }
  for (const q of local) {
    const zoneId = questGiverZone(gd, q) ?? '';
    (stops.find((s) => s.zoneId === zoneId) ?? add(zoneId)).local.push(q);
  }
  return stops;
}
