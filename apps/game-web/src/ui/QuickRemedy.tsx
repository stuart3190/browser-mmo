import './quick-remedy.css';
import { remedyEffect } from '@mmo/game-data';
import { remedyStatus } from '../state/remedy-state';
import { useGame } from './context';
import { useTap } from './tap';

export function QuickRemedy() {
  const { quests, state } = useGame();
  const s = remedyStatus(state);
  const tap = useTap(() => quests.useRemedy());
  if (!s.count) return null;
  return (
    <button
      className="quick-remedy"
      data-testid="quick-remedy"
      data-count={s.count}
      aria-keyshortcuts="H"
      disabled={s.reason !== null}
      {...tap}
      title={`${s.reason ?? `Restore up to ${remedyEffect.heal} health`} · H · ${s.count} carried`}
      aria-label={`Drink remedy, ${s.count} carried${s.reason ? ', ' + s.reason : ''}`}
    >
      <span aria-hidden="true" className="remedy-glyph">
        ✚
      </span>
      <span>Remedy</span>
      <span className="remedy-count">{s.count}</span>
      <kbd>H</kbd>
    </button>
  );
}
