import type { CSSProperties } from 'react';
import type { Item } from '@mmo/schemas';
import { rarityColor } from '@mmo/ui';
import { ItemGlyph } from './ItemGlyph';
import './glyphs.css';
import { useGame } from './context';
import { hoverTooltip } from './hover';

// Engraved guides for vacant equipment slots. New slots retain their text fallback.
const mounts: Record<string, string> = {
  head: 'M5 21V15C5 3 13 4 16 3C19 4 27 3 27 15V21L20 27L19 18L25 14L19 15L16 12L13 15L7 14L13 18L12 27Z M16 4V11M16 18V26',
  shoulders:
    'M2 20Q0 9 10 7L14 11L9 19L2 20M3 22L10 21L12 24L5 25M30 20Q32 9 22 7L18 11L23 19L30 20M29 22L22 21L20 24L27 25M12 17H20M12 20H20',
  chest:
    'M11 4Q16 11 21 4L26 6Q23 13 27 17L23 22L24 26L16 29L8 26L9 22L5 17Q9 13 6 6Z M16 10V20M8 18L16 22L24 18M10 23L16 26L22 23',
  hands:
    'M10 26L9 21L4 14L6 12L11 16L10 6L13 5L14 12L15 3H18L19 12L21 5L24 6L23 14L26 10L28 12L24 22L23 26ZM9 21H24M10 26V29H23V26',
  cloak:
    'M9 9L11 5Q16 1 21 5L23 9L28 28L16 24L4 28ZM10 9L16 13L22 9M10 23L13 15M22 23L19 15M13 7Q16 5 19 7',
  necklace:
    'M4 5Q5 16 14 19M28 5Q27 16 18 19M9 4Q10 13 14 15M23 4Q22 13 18 15M16 16L21 21L16 29L11 21ZM16 20V24',
  waist: 'M3 11Q16 6 29 11V22Q16 18 3 22ZM11 11H21V21H11ZM6 13V18M26 13V18M12 16H16',
  legs: 'M8 4H24L26 27L19 28L16 15L13 28L6 27ZM8 9H24M8 20H14M18 20H24M12 12L10 17M20 12L22 17',
  feet: 'M7 4H21L18 17L25 22L28 23V28H6V22L9 17ZM8 9H20M10 15H18M7 24H25M13 20L16 18',
  ring: 'M10 11C1 16 7 29 16 29S31 16 22 11M10 11L7 6L12 3H20L25 6L22 11L16 15ZM8 7H24M13 7L16 14L19 7M10 16Q6 22 14 25',
  trinket:
    'M16 3L20 10L28 12L24 20L25 25L19 24L16 30L13 24L7 25L8 20L4 12L12 10ZM16 10L21 16L16 22L11 16Z',
  main_hand: 'M11 20L22 5L28 4L27 10L13 22M6 16L17 27M5 26L10 21L12 23L7 28M3 26L7 30M15 18L24 9',
  off_hand:
    'M5 7Q12 7 16 3Q20 7 27 7Q28 22 16 29Q4 22 5 7ZM9 10L16 7L23 10Q23 19 16 24Q9 19 9 10ZM16 7V24',
  ranged: 'M5 7L9 5Q24 8 27 23L25 27M7 7L25 25M6 26L24 8M19 8L25 7L24 13M7 22L4 25M10 25L7 28',
};

/**
 * One slot: vector icon on a category colour, rarity border, stack count,
 * equipped marker. Tap/click selects (details sheet with actions, works on touch); mouse hover
 * shows a tooltip.
 */
export function ItemSlot({
  item,
  label,
  testId,
  placeholder,
}: {
  item: Item | null;
  label?: string;
  testId?: string;
  placeholder?: string;
}) {
  const { state, gameData } = useGame();
  if (!item) {
    const engraving = placeholder && mounts[placeholder.replace(/_\d+$/, '')];
    return (
      <div className="slot empty" data-testid={testId} title={label}>
        {engraving ? (
          <svg
            className="gear-imprint"
            viewBox="0 0 32 32"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.45"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d={engraving} />
          </svg>
        ) : (
          label && <span className="slot-label">{label}</span>
        )}
      </div>
    );
  }
  const color = rarityColor(gameData, item.instance.rarityId);
  const equipped = item.instance.location.kind === 'equipped';
  const selected = state.selectedItemId === item.instance.id;
  return (
    <button
      className={`slot filled cat-${item.template.category}${selected ? ' selected' : ''}`}
      style={{ borderColor: color, '--quality': color } as CSSProperties}
      data-testid={testId}
      data-item-id={item.instance.id}
      aria-label={`${item.template.name}${item.instance.quantity > 1 ? ` x${item.instance.quantity}` : ''}${equipped ? ' (equipped)' : ''}`}
      onClick={() => state.update((s) => (s.selectedItemId = item.instance.id))}
      onPointerEnter={(e) =>
        e.pointerType === 'mouse' && hoverTooltip.show(item.instance.id, e.currentTarget)
      }
      onPointerLeave={() => hoverTooltip.hide()}
    >
      <span className="slot-icon">
        <ItemGlyph template={item.template} />
      </span>
      {item.instance.quantity > 1 && <span className="slot-qty">{item.instance.quantity}</span>}
      {equipped && (
        <span className="slot-equipped" title="Equipped">
          E
        </span>
      )}
      {(item.instance.flags.favourite ||
        item.instance.flags.junk ||
        item.instance.flags.locked ||
        item.instance.durability?.current === 0) && (
        <span className="slot-mark">
          {item.instance.durability?.current === 0
            ? '!'
            : item.instance.flags.locked
              ? '◆'
              : item.instance.flags.favourite
                ? '★'
                : '×'}
        </span>
      )}
      {item.instance.durability &&
        item.instance.durability.current < item.instance.durability.max && (
          <span
            aria-hidden="true"
            className="slot-wear"
            data-worn={item.instance.durability.current < item.instance.durability.max * 0.25}
          >
            <i
              style={{
                width: `${Math.round((item.instance.durability.current / Math.max(1, item.instance.durability.max)) * 100)}%`,
              }}
            />
          </span>
        )}
      {state.pending.has(item.instance.id) && <span className="slot-pending" />}
    </button>
  );
}
