import {
  ContentPackSchema,
  type ContentPack,
  type QuestObjective,
  type ItemTemplate,
} from '@mmo/schemas';
import { chapters, requests, type Clue } from './content/bell-roads';
import { itemTemplates } from './content/items';
import { shapeOverlandRoads } from './content/overland-roads';
import { experienceCurve } from './content/economy';
import { xpToNextLevel } from './rules/xp';

type StoryPack = Extract<ContentPack, { schemaVersion: 3 }>;
type Slot = 'cloak' | 'trinket' | 'necklace' | 'ring';
const relics: Record<string, [Slot, string]> = {
  crownspine: ['trinket', 'Brass Sounding Peg'],
  glasspeak: ['ring', 'Mirror of the Winter Sea'],
  blackglass: ['necklace', 'Smoked Lens Pendant'],
  high_saffron: ['cloak', 'Mantle of Unpaid Debts'],
  veiled_spires: ['trinket', 'Bell of Safe Return'],
};
// Persisted weapon/recipe identifiers depend only on authored continent and weapon keys.
const forges: Record<string, [string, number]> = {
  'landmass.aurelian': ['Amberbound', 5],
  'landmass.frostmere': ['Rimeglass', 12],
  'landmass.cinderwake': ['Cindersteel', 20],
  'landmass.duneshara': ['Sunforged', 28],
  'landmass.veilreach': ['Veilwoven', 36],
};
const fixed = (v: number) => ({ min: v, max: v });
function heirloom(slug: string, level: number, slot: Slot, name: string): ItemTemplate {
  const power = Math.ceil(level / 5);
  return {
    id: 'accessory.' + slot + '.' + slug,
    name,
    description: 'Entrusted to a keeper who followed the lost fleet along the Bell Roads.',
    category: 'accessory',
    rarityId: level >= 38 ? 'epic' : 'rare',
    itemLevel: level,
    requiredLevel: level,
    allowedClassIds: [],
    binding: 'on_pickup',
    maxStack: 1,
    tradeable: false,
    marketplaceAllowed: false,
    vaultAllowed: true,
    accountVaultAllowed: false,
    vendorValue: 0,
    iconId: 'icons/items/' + slug,
    modelId: null,
    equipment: {
      slotType: slot,
      equipmentTypeId: slot,
      maxDurability: null,
      weapon: null,
      baseStats: {
        armor: fixed(level),
        stamina: fixed(power + 3),
        agility: fixed(power),
        intellect: fixed(power),
        strength: fixed(power),
        spirit: fixed(power),
      },
    },
    consumable: null,
    questId: null,
    goesToMaterialPouch: false,
    tags: ['bell_roads'],
  };
}

// Keep story prerequisites stable even if the balance curve changes. Completing a chapter
// at its intended level covers the next region without requiring daily contract grinds.
function chapterXp(level: number, next: number) {
  let total = 0;
  for (let i = level; i < next; i++) total += xpToNextLevel(experienceCurve, i);
  return total;
}

export function makeBellRoads(input: unknown) {
  const atlas = ContentPackSchema.parse(input);
  if (atlas.schemaVersion !== 2) throw Error('Bell Roads requires the authored world atlas');
  atlas.revision++;
  const w = atlas.world;
  shapeOverlandRoads(w.roads);
  const pack: StoryPack = {
    schemaVersion: 3,
    id: 'pack.world.bell_roads',
    revision: 1,
    npcs: [],
    quests: [],
    rewards: [],
    encounters: [],
    serviceOffers: [],
    dungeonEntries: [],
  };
  const items: ItemTemplate[] = [];
  let previous = 'quest.greenvale.marches_home';
  let sender = 'npc.greenvale.elder_maren';
  const stories: StoryPack['quests'] = [];
  for (const [order, c] of chapters.entries()) {
    const slug = c.region;
    const location = (suffix: string) => {
      const result = w.locations.find((l) => l.id === 'location.' + slug + '.' + suffix);
      if (!result) throw Error('Missing ' + slug + ' location ' + suffix);
      return result;
    };
    const npc = (role: string) => {
      const result = w.populations.find((p) => p.id === 'npc.world.' + slug + '.' + role);
      if (!result) throw Error('Missing ' + slug + ' NPC ' + role);
      return result;
    };
    const town = location('town'),
      cave = location('cave'),
      deposit = location('deposits');
    const region = w.regions.find((r) => r.zoneId === town.zoneId)!;
    const zoneId = region.zoneId;
    const level = region.levelBand.min;
    const bossId = 'enemy.bell.' + slug;
    const leader = npc('faction'),
      host = npc('innkeeper'),
      guard = npc('guard'),
      vendor = npc('merchant');
    const resource = deposit.resourceIds
      .map((id) => w.resources.find((r) => r.id === id)!)
      .find((r) => r.gatheringImplemented);
    if (!resource) throw Error('Missing profession in ' + slug);
    const material = w.materials.find((t) => t.id === resource.itemTemplateId)!;
    for (const giver of [leader, host, guard]) giver.runtimeRole = 'quest_giver';
    leader.name = c.keeper;
    cave.name = c.ruin;
    for (const pass of w.travel.filter(
      (t) => t.mode === 'road' && t.fromLocationId.startsWith('location.' + slug + '.pass_'),
    )) {
      const from = w.locations.find((l) => l.id === pass.fromLocationId)!;
      const to = w.locations.find((l) => l.id === pass.toLocationId)!;
      const other = w.regions.find((r) => r.id === to.regionId)!;
      from.name = region.name + ' pass to ' + other.name;
    }
    region.transitionIntent =
      town.name +
      ' offers provisions and regional forging. Hunt ' +
      c.boss +
      ' at ' +
      c.ruin +
      ' or take a job at the inn.';

    const warning =
      c.pattern === 'arc'
        ? 'Get behind the sweeping strike.'
        : c.pattern === 'blast'
          ? 'Leave the marked circle before it bursts.'
          : 'Get out of the narrow charge line.';
    leader.dialogue = [
      'I keep the records of ' +
        town.name +
        '. If you carry a letter from the fleet, bring it here.',
    ];
    guard.dialogue = [
      c.boss + ' guards ' + c.ruin + '. ' + warning + ' Our watch pays a daily bounty.',
    ];
    host.dialogue = [c.side[1]];
    npc('scout').dialogue = [
      'The camp lies on the road to ' +
        c.ruin +
        '. Take the outer path to the beacon if you need to avoid ' +
        c.boss +
        '.',
    ];
    npc('healer').dialogue = [
      'The watch collects ' +
        material.name +
        ' at ' +
        town.name +
        '. Rest clear of enemies to recover before your next fight.',
    ];
    npc('banker').dialogue = [
      'I keep the vaults at ' + town.name + '. Store what you cannot risk selling on the road.',
    ];
    npc('wildlife_keeper').dialogue = [
      'The largest tracks lead beyond the watch beacon. Take the grazing road for an easier hunt.',
    ];
    npc('profession').dialogue = [
      'I forge ' +
        forges[region.landmassId]![0] +
        ' weapons with local supplies. Find ' +
        material.name +
        ' at ' +
        deposit.name +
        '. Trade any surplus with the provisioner.',
    ];
    vendor.dialogue = [
      'Buying ' +
        material.name +
        ' in ' +
        town.name +
        '. I can also take spare equipment from your backpack.',
    ];
    npc('ferryman').dialogue = [
      'Open World within five metres of ' +
        location('port').name +
        ' to book a passage. Travel leaves your local party.',
    ];
    for (const [n, offset] of [
      { x: -7, z: 1 },
      { x: 7, z: -1 },
    ].entries()) {
      w.resourceNodes.push({
        id: 'node.bell.' + slug + '.' + n,
        name: town.name + ' ' + material.name,
        locationId: deposit.id,
        resourceId: resource.id,
        offset,
        quantity: 2,
        regrowMs: 60000,
      });
    }
    // Keep the published settlement, travel and first habitat spawns intact. Scatter
    // additional patrols on the approaches, off the road and clear of discovery markers.
    for (const [source, dx, dz, suffix] of [
      ['grazing', -95, 72, 'Pasture'],
      ['wilds', -130, -120, 'Thicket'],
      ['wilds', 130, 48, 'Ridge'],
      ['deep_wilds', -80, -165, 'Hunting Ground'],
    ] as const) {
      const base = location(source);
      w.locations.push({
        ...base,
        id: 'location.' + slug + '.' + suffix.toLowerCase().replaceAll(' ', '_'),
        name: town.name + ' ' + suffix,
        position: { x: base.position.x + dx, y: 0, z: base.position.z + dz },
      });
    }
    const service = 'service.bell.' + slug + '.';
    pack.serviceOffers.push({
      id: service + 'stock',
      name: 'Sell ' + material.name,
      kind: 'sell',
      minLevel: 1,
      npcId: vendor.id,
      inputs: [{ itemTemplateId: material.id, quantity: 1 }],
      output: null,
      copper: 12,
    });
    const stock: [string, string, number][] = [
      ['weapon.sword.iron_longsword', 'Iron Longsword', 300],
      ['weapon.staff.oak_staff', 'Oak Staff', 300],
      ['weapon.bow.hunting_bow', 'Hunting Bow · equip at level 5', 350],
      ['armor.shield.oak_buckler', 'Oak Buckler', 240],
    ];
    for (const [id, name, cost] of stock)
      pack.serviceOffers.push({
        id: service + id,
        name,
        kind: 'buy',
        minLevel: 1,
        npcId: vendor.id,
        inputs: [],
        output: { itemTemplateId: id, quantity: 1 },
        copper: -cost,
      });

    const [prefix, tier] = forges[region.landmassId]!;
    for (const [baseId, label] of [
      ['weapon.sword.iron_longsword', 'Longsword'],
      ['weapon.staff.oak_staff', 'Staff'],
      ['weapon.bow.hunting_bow', 'Longbow'],
    ] as const) {
      const base = itemTemplates.find((t) => t.id === baseId)!;
      const gear = base.equipment!;
      const kind = gear.equipmentTypeId;
      const id = 'weapon.' + kind + '.' + region.landmassId.split('.')[1];
      const name = prefix + ' ' + label;
      if (!items.some((item) => item.id === id)) {
        const power = Math.ceil(tier / 2);
        const weapon = gear.weapon!;
        items.push({
          ...base,
          id,
          name,
          itemLevel: tier,
          requiredLevel: tier,
          description:
            'Forged in the regional workshops of ' +
            w.landmasses.find((l) => l.id === region.landmassId)!.name +
            '.',
          vendorValue: 40 + tier * 2,
          binding: 'on_equip',
          rarityId: tier >= 28 ? 'rare' : 'uncommon',
          equipment: {
            ...gear,
            maxDurability: 75 + tier,
            baseStats:
              kind === 'staff'
                ? { intellect: fixed(power), spell_power: fixed(power + 10) }
                : kind === 'bow'
                  ? { agility: fixed(power), attack_power: fixed(power + 10) }
                  : { strength: fixed(power), attack_power: fixed(power + 10) },
            weapon: {
              ...weapon,
              minDamage: weapon.minDamage + power,
              maxDamage: weapon.maxDamage + power + 3,
            },
          },
        });
      }
      const wildId = location('wilds').variantIds[0]!;
      const profileId = w.monsterFamilies
        .flatMap((f) => f.variants)
        .find((v) => v.id === wildId)!.lootProfileId;
      const secondary = w.lootProfiles.find((l) => l.id === profileId)!.entries[0]!.itemTemplateId;
      const catalyst = secondary === material.id ? 'material.world.field_hide' : secondary;
      pack.serviceOffers.push({
        id: service + 'forge.' + kind,
        kind: 'craft',
        name: 'Forge ' + name + ' · level ' + tier,
        minLevel: tier,
        npcId: npc('profession').id,
        inputs: [
          { itemTemplateId: material.id, quantity: 4 },
          { itemTemplateId: catalyst, quantity: 1 },
        ],
        output: { itemTemplateId: id, quantity: 1 },
        copper: -tier * 10,
      });
    }
    // Relocate no old spawn. The keeper stands beyond the entrance and its discovery radius.
    const lootRewardId = 'loot.bell.' + slug;
    pack.rewards.push({
      kind: 'loot',
      id: lootRewardId,
      value: {
        rolls: 1,
        emptyChance: 0,
        entries: [
          {
            itemTemplateId: material.id,
            weight: 1,
            minQuantity: 1,
            maxQuantity: 3,
            rarityId: null,
          },
        ],
        currency: { currencyId: 'gold', min: level * 4, max: level * 7 },
      },
    });
    const damage = level * 2 + 8;
    pack.encounters.push({
      id: 'encounter.bell.' + slug,
      lootRewardId,
      enemy: {
        id: bossId,
        name: c.boss,
        level: level + 1,
        maxHealth: 155 + level * 21,
        family: 'bell_warden',
        xpReward: 90 + level * 14,
        isBoss: true,
        isWorldBoss: true,
        modelId:
          c.pattern === 'arc'
            ? 'greybox:construct'
            : c.pattern === 'blast'
              ? 'greybox:elemental'
              : 'greybox:quadruped',
        combat: {
          damage: { min: damage, max: damage + 8 },
          armor: Math.ceil(level / 2),
          attackSpeedMs: 3100,
          aggroRange: 10,
          leashRange: 35,
          moveSpeed: 2.8,
          corpseMs: 5500,
          ...(c.pattern === 'blast'
            ? { attackRange: 11, windupMs: 1750, groundStrikeRadius: 4 }
            : c.pattern === 'arc'
              ? { attackRange: 6, windupMs: 1900, cleaveArcDegrees: 135 }
              : { attackRange: 9, windupMs: 1300, cleaveArcDegrees: 52 }),
        },
      },
      placements: [
        {
          zoneId,
          spawn: {
            id: 'spawn.bell.' + slug,
            refId: bossId,
            kind: 'enemy',
            quantity: 1,
            position: { ...cave.position, z: cave.position.z + 32 },
            rotationY: Math.PI,
            respawnMs: 60000,
            interactRadius: 3,
            groupId: null,
            wanderRadius: 0,
          },
        },
      ],
    });
    pack.dungeonEntries.push({
      id: 'dungeon.bell.' + slug,
      locationId: cave.id,
      name: c.ruin,
      recommendedLevel: level + 1,
      mode: 'shared_world',
      enemyIds: [bossId],
      description: 'Shared ruin. ' + c.boss + ' waits 32 m north of the entrance. ' + warning,
    });

    function objective(key: Clue, label: string): QuestObjective {
      switch (key) {
        case 'hunt':
        case 'veteran':
        case 'guardian':
          return {
            id: key,
            kind: 'kill',
            enemyId:
              key === 'guardian'
                ? bossId
                : location(key === 'hunt' ? 'wilds' : 'deep_wilds').variantIds[0]!,
            count: 1,
            label,
          };
        case 'ferryman':
        case 'healer':
        case 'scout':
        case 'merchant':
          return { id: key, kind: 'talk', npcId: npc(key).id, label };
        default:
          return { id: key, kind: 'explore', zoneId, areaId: location(key).id, label };
      }
    }
    const storyId = 'quest.bell.' + slug;
    const reward = 'reward.bell.' + slug;
    const relic = relics[slug];
    const gift = relic ? heirloom(slug, c.level, ...relic) : null;
    if (gift) items.push(gift);
    pack.rewards.push({
      kind: 'quest',
      id: reward,
      value: {
        xp: chapterXp(c.level, chapters[order + 1]?.level ?? 50),
        currency: [{ currencyId: 'gold', amount: 120 + level * 22 }],
        items: gift
          ? [{ itemTemplateId: gift.id, quantity: 1 }]
          : [{ itemTemplateId: material.id, quantity: 2 }],
      },
    });
    const instructions =
      region.name +
      ' · ' +
      town.name +
      '. ' +
      c.clues.map(([, line]) => line + '.').join(' ') +
      ' Report to ' +
      c.keeper +
      '.';
    stories.push({
      id: storyId,
      name: c.title,
      description: instructions,
      giverNpcId: sender,
      turnInNpcId: leader.id,
      minLevel: c.level,
      prerequisites: [previous],
      repeatable: false,
      objectives: c.clues.map(([key, label]) => objective(key, label)),
      dialogue: {
        offer: c.letter,
        inProgress: instructions,
        readyToTurnIn: c.reply,
        completed: c.reply,
      },
      rewardId: reward,
      placeholder: false,
    });
    sender = leader.id;
    previous = storyId;
    const [, request, stop] = c.side;
    const stopName = ['scout', 'ferryman', 'merchant', 'healer'].includes(stop)
      ? npc(stop).name
      : location(stop).name;
    const side = 'side.' + slug,
      bounty = 'bounty.' + slug;
    const [source, response] = requests[slug]!;
    const need =
      source === 'hide' ? w.materials.find((t) => t.id === 'material.world.field_hide')! : material;
    const units = source === 'hide' ? 1 : 2;
    const local =
      'Bring ' +
      units +
      ' ' +
      need.name +
      ' to ' +
      host.name +
      '. Check in at ' +
      stopName +
      '. ' +
      (source === 'escort' ? 'Clear the threat on the road. ' : '') +
      'Find supplies at ' +
      (source === 'hide' ? location('grazing').name : deposit.name) +
      '.';
    const sideGoals: QuestObjective[] = [objective(stop, 'Check in · ' + stopName)];
    if (source === 'escort')
      sideGoals.push(objective('hunt', 'Clear the threat in ' + location('wilds').name));
    if (source === 'hide')
      sideGoals.push({
        kind: 'kill',
        id: 'hide',
        enemyId: location('grazing').variantIds[0]!,
        count: 1,
        label: 'Hunt for a fresh hide in the grazing grounds',
      });
    sideGoals.push({
      kind: 'collect',
      id: 'stores',
      itemTemplateId: need.id,
      count: units,
      consumeOnTurnIn: true,
      label: 'Deliver ' + need.name + ' to the inn',
    });
    pack.quests.push({
      id: 'quest.' + side,
      name: c.side[0],
      description: local,
      giverNpcId: host.id,
      turnInNpcId: null,
      minLevel: level,
      prerequisites: [],
      repeatable: false,
      objectives: sideGoals,
      dialogue: { offer: request, inProgress: local, readyToTurnIn: response, completed: response },
      rewardId: 'reward.' + side,
      placeholder: false,
    });
    const notice = 'Hunt ' + c.boss + ' at ' + c.ruin + '. ' + warning;
    pack.quests.push({
      id: 'quest.' + bounty,
      name: 'Bounty · ' + c.boss,
      description: notice,
      giverNpcId: guard.id,
      turnInNpcId: null,
      minLevel: level,
      prerequisites: [],
      repeatable: true,
      repeatCooldownMs: 86400000,
      objectives: [objective('guardian', 'Defeat ' + c.boss + ' at ' + c.ruin)],
      dialogue: {
        offer:
          'The road past ' +
          c.ruin +
          ' has gone quiet again. The watch pays once every 24 hours for a fresh hunt.',
        inProgress: notice,
        readyToTurnIn: 'The path through ' + c.ruin + ' is clear. You have earned this bounty.',
        completed: 'Your bounty is paid. The watch will post a new contract after 24 hours.',
      },
      rewardId: 'reward.' + bounty,
      placeholder: false,
    });
    for (const [key, share] of [
      [side, 0.3],
      [bounty, 0.15],
    ] as const)
      pack.rewards.push({
        kind: 'quest',
        id: 'reward.' + key,
        value: {
          xp: Math.round(share * xpToNextLevel(experienceCurve, level)),
          currency: [{ currencyId: 'gold', amount: 70 + level * 12 }],
          items: [],
        },
      });
  }
  pack.quests.unshift(...stories);
  for (const quest of pack.quests) quest.hideUntilAvailable = true;
  return { atlas, pack, items };
}
