import { useMemo } from 'react';
import type { QuestDefinition } from '@mmo/schemas';
import { questMap } from '../state/quest-map';
import { questGiverZone } from '../state/quest-navigation';
import { useGame } from './context';
import './quest-map.css';

export function QuestMap({ track }: { track: (id: string) => void }) {
  const { gameData: gd, state, controls } = useGame();
  const stops = useMemo(() => questMap(gd), [gd]);
  const views = new Map(state.quests.map((v) => [v.questId, v]));
  const story = stops.flatMap((s) => s.story);
  const done = (q: QuestDefinition) => views.get(q.id)?.state === 'completed';
  const next = story.find((q) => !done(q));
  function entry(q: QuestDefinition) {
    const v = views.get(q.id);
    const available = v?.state === 'available',
      active = v?.state === 'active' || v?.state === 'ready_to_turn_in';
    const origin = questGiverZone(gd, q);
    const status = done(q)
      ? '✓ Complete'
      : available
        ? 'Offered'
        : v?.state === 'ready_to_turn_in'
          ? 'Ready to return'
          : active
            ? 'In progress'
            : 'Locked';
    return (
      <li
        key={q.id}
        data-chapter={q.id}
        data-chapter-state={done(q) ? 'done' : active || available ? 'current' : 'locked'}
      >
        <strong>{q.name}</strong>
        <div className={done(q) || active ? 'ready' : 'muted'}>
          {status} · Lv {q.minLevel}
          {q.repeatable ? ' · Daily' : ''}
        </div>
        {q.prerequisites.map((id) => (
          <div key={id}>
            After {gd.quest(id).name} {done(gd.quest(id)) ? '✓' : ''}
          </div>
        ))}
        <div className="muted">
          {q.giverNpcId && gd.npcs.get(q.giverNpcId)?.name} · {origin && gd.zone(origin).name}
        </div>
        {(active || available) && (
          <button className="secondary" onClick={() => track(q.id)}>
            {available ? 'Guide to giver' : 'Track quest'}
          </button>
        )}
      </li>
    );
  }
  return (
    <section className="quest-map small" aria-label="Story and side quests">
      <p className="chapter-progress">
        <span className="emblem" data-emblem="book" aria-hidden="true" />
        <strong>
          {story.filter(done).length} / {story.length} chapters
        </strong>{' '}
        · Level {state.character.level}
        <progress
          value={story.filter(done).length}
          max={story.length}
          aria-label="Completed chapters"
        />
      </p>
      {stops.map((stop, i) => (
        <details
          key={i}
          open={next ? stop.story.includes(next) : stop.zoneId === controls.zoneId()}
        >
          <summary>
            {gd.zones.get(stop.zoneId)?.name ?? 'Elsewhere'} · {stop.story.filter(done).length}/
            {stop.story.length}
            {stop.zoneId === controls.zoneId() ? ' · Here' : ''}
          </summary>
          <ol start={story.indexOf(stop.story[0]!) + 1}>{stop.story.map(entry)}</ol>
          {stop.local.length > 0 && (
            <div className="quest-branch">
              <strong>Optional work</strong>
              <ul>{stop.local.map(entry)}</ul>
            </div>
          )}
        </details>
      ))}
    </section>
  );
}
