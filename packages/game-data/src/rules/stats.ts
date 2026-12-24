import type {
  CharacterClass,
  CharacterSpecialisation,
  CharacterStats,
  StatBlock,
  StatKey,
} from '@mmo/schemas';

export function addStats(...blocks: StatBlock[]): StatBlock {
  const out: StatBlock = {};
  for (const block of blocks) {
    for (const [key, value] of Object.entries(block) as [StatKey, number][]) {
      out[key] = (out[key] ?? 0) + value;
    }
  }
  return out;
}

export function scaleStats(block: StatBlock, factor: number): StatBlock {
  const out: StatBlock = {};
  for (const [key, value] of Object.entries(block) as [StatKey, number][]) {
    out[key] = value * factor;
  }
  return out;
}

/** Base stats of a class at a level (before gear). */
export function baseStatsForLevel(cls: CharacterClass, level: number): StatBlock {
  return addStats(cls.baseStats, scaleStats(cls.statsPerLevel, Math.max(0, level - 1)));
}

/** Existing specialisation IDs grant one passive package, growing every ten levels.
 * Stored equipment, the base class, active bar and cooldowns are unchanged when switching. */
const paths: ReadonlyMap<string, StatBlock> = new Map<string, StatBlock>([
  ['spec.warrior.guardian', { armor: 16, stamina: 5 }],
  ['spec.warrior.berserker', { strength: 7, crit_rating: 15 }],
  ['spec.warrior.warlord', { attack_power: 10, max_health: 16 }],
  ['spec.mage.fire', { spell_power: 6, crit_rating: 12 }],
  ['spec.mage.frost', { intellect: 4, armor: 12 }],
  ['spec.mage.arcane', { intellect: 6, max_mana: 36 }],
  ['spec.mage.necromancy', { spell_power: 4, max_health: 18 }],
  ['spec.ranger.marksman', { agility: 7, attack_power: 3 }],
  ['spec.ranger.beastmaster', { stamina: 7, agility: 4 }],
  ['spec.ranger.assassin', { crit_rating: 36, attack_power: 8 }],
  ['spec.cleric.healer', { spirit: 7, max_mana: 24 }],
  ['spec.cleric.holy_warrior', { armor: 14, strength: 5 }],
  ['spec.cleric.dark_priest', { spell_power: 6, crit_rating: 14 }],
]);

export function pathBonus(
  cls: CharacterClass,
  level: number,
  path: CharacterSpecialisation | undefined,
): StatBlock | undefined {
  if (
    !path ||
    path.classId !== cls.id ||
    !cls.specialisationIds.includes(path.id) ||
    level < path.unlockLevel
  )
    return undefined;
  const bonus = paths.get(path.id);
  return bonus ? scaleStats(bonus, 1 + Math.floor((level - path.unlockLevel) / 10)) : undefined;
}

/** Total stats = class base, passive specialisation and usable equipment. */
export function computeCharacterStats(
  cls: CharacterClass,
  level: number,
  equippedItemStats: StatBlock[],
  path?: CharacterSpecialisation,
): CharacterStats {
  const base = baseStatsForLevel(cls, level);
  const fromEquipment = addStats(...equippedItemStats);
  const fromSpecialisation = pathBonus(cls, level, path);
  if (path && fromSpecialisation)
    return {
      base,
      fromEquipment,
      specialisationId: path.id,
      fromSpecialisation,
      total: addStats(base, fromEquipment, fromSpecialisation),
    };
  return { base, fromEquipment, total: addStats(base, fromEquipment) };
}
