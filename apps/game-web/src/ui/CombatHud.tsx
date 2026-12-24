import { useEffect, useState } from 'react';
import { useGame } from './context';
import { resourcePoints } from '@mmo/game-data';
import './combat-resource.css';

const pct = (v: number, max: number) => (max > 0 ? Math.max(0, Math.min(100, (v / max) * 100)) : 0);

function Bar({
  value,
  max,
  kind,
  testId,
}: {
  value: number;
  max: number;
  kind: 'hp' | 'xp';
  testId: string;
}) {
  return (
    <div
      className={`bar bar-${kind}`}
      data-testid={testId}
      data-value={value}
      data-max={max}
      role="progressbar"
      aria-valuenow={value}
      aria-valuemax={max}
    >
      <div className="bar-fill" style={{ width: `${pct(value, max)}%` }} />
      <span className="bar-text">
        {Math.round(value)} / {max}
        {kind === 'xp' && ' XP'}
        {kind === 'hp' && ` (${Math.round(pct(value, max))}%)`}
      </span>
    </div>
  );
}

/** Local animation of server-provided deadlines. No gameplay state changes here. */
function ResourceBar() {
  const { state, gameData } = useGame();
  const pool = state.resource;
  const [now, setNow] = useState(Date.now());
  const fullAt = pool?.fullAtLocal ?? 0;
  useEffect(() => {
    setNow(Date.now());
    if (fullAt <= Date.now()) return;
    const timer = setInterval(() => {
      const tick = Date.now();
      setNow(tick);
      if (tick >= fullAt) clearInterval(timer);
    }, 200);
    return () => clearInterval(timer);
  }, [fullAt]);
  if (!pool) return null;
  const resource = gameData.characterClass(state.character.classId).resource;
  const value = resourcePoints(pool.maximum, fullAt, now);
  return (
    <div
      className={`bar bar-resource pool-${resource}`}
      data-testid="player-resource"
      role="progressbar"
      aria-label={resource}
      aria-valuenow={value}
      aria-valuemax={pool.maximum}
    >
      <div className="bar-fill" style={{ width: `${pct(value, pool.maximum)}%` }} />
      <span className="bar-text">
        {resource} {value} / {pool.maximum}
      </span>
    </div>
  );
}

/** Own frame: name, level, health, XP. Replaces the old status panel. */
export function PlayerFrame() {
  const { state, gameData } = useGame();
  const c = state.character;
  const v = state.vitals;
  const prog = state.progress;
  return (
    <div className="panel frame player-frame" data-testid="player-frame">
      <div className="hero-roundel" title={gameData.characterClass(c.classId).name}>
        <span className="hero-art" data-hero={c.classId} aria-hidden="true" />
        <span className="rank">
          <span className="sr-only">Level </span>
          {prog?.level ?? c.level}
        </span>
      </div>
      <div className="frame-title">
        <strong title={c.name}>{c.name}</strong>
        <span className="class-title">{gameData.characterClass(c.classId).name}</span>
        {v?.inCombat && <span className="tag combat-tag">In combat</span>}
        {v?.dead && <span className="tag dead-tag">Dead</span>}
      </div>
      {v && <Bar value={v.health} max={v.maxHealth} kind="hp" testId="player-hp" />}
      <ResourceBar />
      {prog && (
        <Bar value={prog.xp} max={Math.max(1, prog.xpToNext)} kind="xp" testId="player-xp" />
      )}
      <div
        className="muted small zone-line"
        title={v?.inCombat ? 'Hold your ground' : 'Rest outside combat to recover'}
      >
        {state.zoneName}
      </div>
    </div>
  );
}

/** Target frame: name, level, health bar with %, dead state, attack/stop and clear. */
export function TargetFrame() {
  const { state, combat } = useGame();
  const t = state.targetInfo();
  if (!t) return null;
  const hostile = t.kind === 'enemy';
  return (
    <div
      className={`panel frame target-frame${t.dead ? ' is-dead' : ''}`}
      data-testid="target-frame"
      data-target-id={t.id}
    >
      <div className="frame-title">
        <strong>{t.name}</strong>
        {t.level !== undefined && <span className="muted"> · level {t.level}</span>}
        {t.dead && <span className="tag dead-tag">Dead</span>}
        <button
          className="icon-button"
          aria-label="Clear target"
          onClick={() => combat.target(null)}
        >
          ×
        </button>
      </div>
      {t.maxHealth !== undefined && (
        <Bar value={t.health ?? 0} max={t.maxHealth} kind="hp" testId="target-hp" />
      )}
      {t.attackCue && !t.dead && (
        <div className="attack-warning" role="status">
          {t.attackCue.cleave
            ? 'Amber sweep — flank or pass behind the sentinel!'
            : t.attackCue.groundPosition
              ? 'Ground surge — move out of the blue mark! Spread out!'
              : t.refId === 'enemy.greenvale.hollow_lantern'
                ? 'Gathering light — hide behind stone or leave the violet ring!'
                : 'Heavy bite — step outside the amber ring!'}
        </div>
      )}
      {hostile && !t.dead && (
        <button
          className={state.target.attacking ? 'attack-toggle active' : 'attack-toggle'}
          onClick={() => combat.toggleAttack()}
          data-testid="attack-toggle"
        >
          {state.target.attacking ? 'Stop attacking' : 'Attack'} <kbd>F</kbd>
        </button>
      )}
      {state.combatLine && (
        <div className={`combat-line ${state.combatLine.kind}`} data-testid="combat-line">
          {state.combatLine.text}
        </div>
      )}
    </div>
  );
}

/** Shown while dead. The button unlocks on the server-provided time; the server re-checks anyway. */
export function DeathOverlay() {
  const { state, combat, controls, gameData } = useGame();
  const [now, setNow] = useState(Date.now());
  const dead = state.vitals?.dead ?? false;
  useEffect(() => {
    if (!dead) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [dead]);
  if (!dead) return null;
  const at = state.vitals?.respawnAvailableAt ?? 0;
  const wait = Math.max(0, Math.ceil((at - (now + state.serverOffsetMs)) / 1000));
  return (
    <div
      className="panel death-overlay"
      data-testid="death-overlay"
      role="alertdialog"
      aria-label="You died"
    >
      <img src="/belfry.svg" width="126" height="68" alt="" />
      <h2>You died</h2>
      <p className="muted">No items or experience are lost.</p>
      {(() => {
        // Same rule as the server: the nearest respawn point to where you fell.
        const zoneId = controls.zoneId();
        const at = controls.position();
        if (!zoneId || !at) return null;
        const points = gameData.zone(zoneId).respawnPoints;
        let best: { name: string; d: number } | null = null;
        for (const p of points) {
          const d = Math.hypot(p.position.x - at.x, p.position.z - at.z);
          if (!best || d < best.d) best = { name: p.name, d };
        }
        return best ? (
          <p className="small" data-testid="respawn-at">
            You will return at {best.name}.
          </p>
        ) : null;
      })()}
      <button disabled={wait > 0} onClick={() => combat.respawn()} data-testid="respawn">
        {wait > 0 ? `Respawn in ${wait}s` : 'Respawn'}
      </button>
    </div>
  );
}
