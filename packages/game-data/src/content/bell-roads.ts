/**
 * The Bell Roads. Keys, order, individual encounters and objectives are authored,
 * never chosen by a random generator. Keep existing keys stable for saved progress.
 * Each chapter hands the next letter to the player at the previous turn-in NPC.
 */
export type Clue =
  | 'port'
  | 'camp'
  | 'beacon'
  | 'cave'
  | 'deposits'
  | 'scout'
  | 'ferryman'
  | 'healer'
  | 'merchant'
  | 'hunt'
  | 'veteran'
  | 'guardian';
export interface Chapter {
  region: string;
  level: number;
  keeper: string;
  ruin: string;
  boss: string;
  pattern: 'arc' | 'blast' | 'lunge';
  title: string;
  letter: string;
  clues: [Clue, string][];
  reply: string;
  side: [string, string, Clue];
}

export const chapters: Chapter[] = [
  {
    region: 'amber_coast',
    level: 4,
    keeper: 'Nessa Flint',
    ruin: 'The Drowned Customs House',
    boss: 'Salt Collector',
    pattern: 'arc',
    title: 'The Letter in the Fish',
    letter:
      'A fishmonger found my handwriting inside a sealed herring this morning. I have never written to Tidecross. Find out who else is sending letters in my name.',
    clues: [
      ['ferryman', 'Ask the shipmaster about the herring boats'],
      ['hunt', 'Take down the outlaw selling forged warrants'],
      ['camp', 'Match the wax seal at the expedition camp'],
    ],
    reply:
      'That seal belonged to a keeper who sank with her ship. She was my sister. The ink smells of pine resin.',
    side: [
      'Green Glass',
      'A child cut her foot on a bottle washed ashore. I need dressings and someone to check the tide line.',
      'port',
    ],
  },
  {
    region: 'elderwood',
    level: 7,
    keeper: 'Orrin Moss',
    ruin: 'The Root Cellar',
    boss: 'Widow of Thorns',
    pattern: 'lunge',
    title: 'Rings Inside the Bark',
    letter:
      'My sister carved every voyage on a pine at Pinewatch. Look for a fresh cut inside the oldest ring. She wrote backward when the seas were rough.',
    clues: [
      ['scout', 'Ask the scout where the oldest pine fell'],
      ['deposits', 'Read the buried rings at Resource Hollow'],
      ['beacon', 'Trace the last cut to the watch beacon'],
    ],
    reply:
      'I can read it. “On the day we drowned, the mountains rang.” Highcairn keeps a register of every avalanche.',
    side: [
      'Sap for the Seam',
      'The expedition tent leaks in a dozen places. Bring a repair bundle and check the seams in person.',
      'camp',
    ],
  },
  {
    region: 'crownspine',
    level: 9,
    keeper: 'Yara Pike',
    ruin: 'Halls of the First Note',
    boss: 'The Bell Ox',
    pattern: 'blast',
    title: 'An Avalanche of Brass',
    letter:
      'The register is behind a brass door. A beast with a clapper in its chest has kept it shut since the night the fleet was lost.',
    clues: [
      ['camp', 'Read the survey line at the mountain camp'],
      ['cave', 'Find the brass door at the ruined halls'],
      ['guardian', 'Silence the Bell Ox'],
    ],
    reply:
      'Snow did fall that night. Under the ice we found a brass tuning peg engraved with the depths of four distant seas. The coldest is near Brinehaven.',
    side: [
      'A Climber’s Return',
      'Our rope maker is due back. Carry supplies to the ridge and see if her signal is lit.',
      'beacon',
    ],
  },
  {
    region: 'brinebreak',
    level: 12,
    keeper: 'Torra Skell',
    ruin: 'Whalebone Chapel',
    boss: 'The Pale Cantor',
    pattern: 'lunge',
    title: 'A Ship Beneath the Ice',
    letter:
      'The first depth on the peg is barely a fathom. A ship could never sail there. Look beneath the docks at Brinehaven.',
    clues: [
      ['port', 'Inspect the ice below Brinehaven Docks'],
      ['healer', 'Ask about the survivor with the frozen hands'],
      ['hunt', 'Drive the frostfang from the stranded crew'],
    ],
    reply:
      'A sailor walked in with a sailcloth map folded under his tongue. He had been dead for thirty winters. His hearth in Whitepine is still warm.',
    side: [
      'Thaw Line',
      'Our small boats are wearing through their runners. Bring material and check the mooring line.',
      'ferryman',
    ],
  },
  {
    region: 'whitepine',
    level: 16,
    keeper: 'Anik Vale',
    ruin: 'Cairn of the Missing',
    boss: 'Ashen Widow',
    pattern: 'blast',
    title: 'Last Embers',
    letter:
      'I remember that house. The family left a fire for their father and paid a stranger to tend it. I want to know who kept taking the money.',
    clues: [
      ['merchant', 'Follow the firewood receipts'],
      ['hunt', 'Stop the outlaw collecting the widow’s rent'],
      ['veteran', 'Confront the gang leader in the deep wilderness'],
    ],
    reply:
      'No one tended that fire. The coals draw heat from somewhere under the marsh. When we lifted the grate, we heard a woman counting.',
    side: [
      'A Narrow Sledge',
      'A sledge has to pass through the brush by night. Mark a safe stretch and bring fresh fittings.',
      'scout',
    ],
  },
  {
    region: 'rimefen',
    level: 18,
    keeper: 'Linn Reed',
    ruin: 'The Mud Choir',
    boss: 'Blackwater Piper',
    pattern: 'arc',
    title: 'The Number Below Zero',
    letter:
      'She counts down to one, then starts again. Find the camp that mapped the warm pools. They heard the voice before we did.',
    clues: [
      ['camp', 'Examine the camp records of hot springs'],
      ['cave', 'Listen at the mouth of the Mud Choir'],
      ['beacon', 'Compare the sequence at the fen beacon'],
    ],
    reply:
      'She counts the boats still trapped below the ice. As long as the last bell hangs at Glassreach, there will always be one.',
    side: [
      'Mud Fever',
      'The pools are giving people a fever. We are sending a bundle to the healer.',
      'healer',
    ],
  },
  {
    region: 'glasspeak',
    level: 20,
    keeper: 'Sera Snow',
    ruin: 'The Mirror Belfry',
    boss: 'Sixfold Echo',
    pattern: 'arc',
    title: 'The Last Bell in Winter',
    letter:
      'The Glassreach bell is a mirror. Strike its keeper when the reflection turns away and see who has been counting.',
    clues: [
      ['scout', 'Learn the approach to the Mirror Belfry'],
      ['guardian', 'Overcome Sixfold Echo at the belfry'],
    ],
    reply:
      'The counting stopped. A single hull broke through the ice with no one aboard. Its ballast was red hot and stamped with a Coalshore kiln mark.',
    side: [
      'Polished Steps',
      'The shrine steps are almost glass. Bring gritting supplies and inspect the footing around the entrance.',
      'cave',
    ],
  },
  {
    region: 'ashstrand',
    level: 22,
    keeper: 'Bennet Coal',
    ruin: 'Kiln Nine',
    boss: 'Mouth of Cinders',
    pattern: 'blast',
    title: 'Ballast That Floats',
    letter:
      'Coalshore sold stone to the fleet, then bought it all back the morning after the wreck. Someone knew what would happen.',
    clues: [
      ['ferryman', 'Check the salvage receipts at the docks'],
      ['deposits', 'Inspect the weightless stone at Resource Hollow'],
      ['hunt', 'Clear the scorpion guarding the haul road'],
    ],
    reply:
      'Listen to the stone when it cools. Those are names. The kiln master was paid by the name, and his paymaster rode east.',
    side: [
      'Wharf Repairs',
      'A rope barge came in smoking. Bring supplies for the new gangway and find the damaged quay.',
      'port',
    ],
  },
  {
    region: 'embersteppe',
    level: 24,
    keeper: 'Mara Quill',
    ruin: 'The Hollow Mint',
    boss: 'Copper Judge',
    pattern: 'lunge',
    title: 'The Price of a Name',
    letter:
      'Every coin in Ember Rest used to bear a king. The new coins bear the faces of ordinary sailors. Find the dies.',
    clues: [
      ['merchant', 'Have the newest coin weighed'],
      ['cave', 'Check the mint’s stamp at the entrance'],
      ['veteran', 'Defeat the outlaw carrying the stolen dies'],
    ],
    reply:
      'These faces are pressed into the metal from inside. A root fibre runs along each edge. Only the trees in Redroot grow through solid copper.',
    side: [
      'Road of Hooves',
      'A caravan has lost an axle. Deliver supplies and get the scout’s report on the road.',
      'scout',
    ],
  },
  {
    region: 'redroot',
    level: 26,
    keeper: 'Viv Briar',
    ruin: 'The Splintered Nursery',
    boss: 'Cradle Thief',
    pattern: 'blast',
    title: 'A Forest of Masts',
    letter:
      'The trees at Redroot look like ships if you stand in the old lookout. One of them still flies the fleet’s pennant.',
    clues: [
      ['beacon', 'Sight the pennant from the watch beacon'],
      ['hunt', 'Quench the cinderling burning the roots'],
      ['camp', 'Read the pledge carved at the camp'],
    ],
    reply:
      'The old pledge gives every lost soul a tree until their name is called. The obsidian workers have been cutting them down.',
    side: [
      'The Last Seedling',
      'Our last sapling needs a screen against hot wind. Bring supplies and speak to the camp surveyor’s supplier.',
      'merchant',
    ],
  },
  {
    region: 'blackglass',
    level: 28,
    keeper: 'Solvi Kerr',
    ruin: 'The Smoked Observatory',
    boss: 'Obsidian Lens',
    pattern: 'blast',
    title: 'The Lens Turned Inland',
    letter:
      'The smoke used to drift harmlessly to sea. Someone turned the observatory lens on the nursery. Break the mechanism before dawn reaches the ridge.',
    clues: [
      ['cave', 'Inspect the track beneath the lens'],
      ['guardian', 'Shatter the Obsidian Lens'],
      ['beacon', 'Check the darkened ridge from the beacon'],
    ],
    reply:
      'The trees are safe. Inside the lens was a map of wells. The second mark on your tuning peg fits the deepest one at Palmrest.',
    side: [
      'An Eye for Glass',
      'A watchman was nearly blinded by a shard. Gather supplies and make sure the healer has seen him.',
      'healer',
    ],
  },

  {
    region: 'oasis_reach',
    level: 30,
    keeper: 'Hadi Linn',
    ruin: 'The Inverted Well',
    boss: 'Thirst Made Flesh',
    pattern: 'arc',
    title: 'The Sea in a Bucket',
    letter:
      'The Palmrest wells yield fresh water by day and seawater by night. Ask the healer what happens to those who drink after sunset.',
    clues: [
      ['healer', 'Interview the healer about salt dreams'],
      ['deposits', 'Test the seep at Resource Hollow'],
      ['camp', 'Read the dreamers’ travel journals'],
    ],
    reply:
      'They all dream the same crossing. In every dream a caravan arrives at Windcut with an empty seat for each of the dead.',
    side: [
      'At the End of the Rope',
      'My well rope snapped. Bring fittings and check the shaft at the old ruin.',
      'cave',
    ],
  },
  {
    region: 'windcut',
    level: 32,
    keeper: 'Rana East',
    ruin: 'Hall of the Reed Organ',
    boss: 'North Wind',
    pattern: 'lunge',
    title: 'Seats for the Departed',
    letter:
      'The driver swears his passengers paid in shells. Find his toll keeper and see if a name is scratched inside each shell.',
    clues: [
      ['hunt', 'Defeat the highwayman hiding the toll sacks'],
      ['merchant', 'Ask the provisioner to identify the shell money'],
    ],
    reply:
      'My own father’s name was inside the first one. His shell came from a salt flat where the dry earth has started to move like water.',
    side: [
      'A Banner in Rags',
      'The last gale took our banner. Bring what you can to mend it and inspect the pole at the beacon.',
      'beacon',
    ],
  },
  {
    region: 'saltmarch',
    level: 33,
    keeper: 'Esme Rusk',
    ruin: 'The White Hold',
    boss: 'Brine Miller',
    pattern: 'blast',
    title: 'The Salt Tide',
    letter:
      'When the salt rolls in, it leaves footsteps behind. Follow them until they reach the old prison.',
    clues: [
      ['port', 'Check Saltwatch Docks for dry footprints'],
      ['cave', 'Follow the prisoners’ trail to the White Hold'],
      ['veteran', 'Kill the veteran sandstrider circling the trail'],
    ],
    reply:
      'The prisoners escaped through the walls. Every footstep contains the same fragment of a stair. Take it to the keepers at Broken Steps.',
    side: [
      'Running on Empty',
      'The water cart is overdue. Gather stock for a relief run and look for it near the camp.',
      'camp',
    ],
  },
  {
    region: 'broken_steps',
    level: 35,
    keeper: 'Perin Moss',
    ruin: 'The Stair Without a Top',
    boss: 'Step Eater',
    pattern: 'arc',
    title: 'One Stair Too Many',
    letter:
      'The stair fragment points upward at night. Have the scout count the steps with you. Stop when the numbers repeat.',
    clues: [
      ['scout', 'Compare both counts with the scout'],
      ['camp', 'Find the repeated number on the camp chart'],
      ['hunt', 'Still the stonekin resetting the steps'],
    ],
    reply:
      'The last step faces the dunes. I can hear water rushing above our heads. Sunsea has a tide table for the sky.',
    side: [
      'The Surveyor’s Plumb',
      'The mason dropped her plumb line. Check our stores and gather spare materials.',
      'merchant',
    ],
  },
  {
    region: 'sunsea',
    level: 36,
    keeper: 'Jori Dusk',
    ruin: 'The Sand Clock',
    boss: 'Minute Hand',
    pattern: 'lunge',
    title: 'High Tide at Noon',
    letter:
      'The Sunsea chart predicts a wave above the dunes at noon. Climb to the watch and record what it carries.',
    clues: [
      ['beacon', 'Read the shadow cast by the wave'],
      ['veteran', 'Stop the ashscorpion digging under the clock'],
      ['cave', 'Find the drowned hour at the Sand Clock'],
    ],
    reply:
      'The wave carries thousands of tiny bells. Each chimes in the voice of a missing sailor. Saffron Crown claims it owns every one.',
    side: [
      'Shade for the Wounded',
      'The field tents are packed with travellers. Gather material and ask how many beds the healer needs.',
      'healer',
    ],
  },
  {
    region: 'high_saffron',
    level: 38,
    keeper: 'Ansa Gold',
    ruin: 'Court of Quiet',
    boss: 'Keeper of the Tax',
    pattern: 'arc',
    title: 'A Tax on Silence',
    letter:
      'Once a year, a collector takes the voices of those who cannot pay. Steal the receipt book from the Court of Quiet and read it aloud.',
    clues: [
      ['merchant', 'Check a receipt against the market ledger'],
      ['guardian', 'Break the Keeper of the Tax at the court'],
    ],
    reply:
      'Every receipt is cancelled. The voices are free, but no one remembers how to find home. The third depth is a fog bank off Mistwood Shore.',
    side: [
      'Bread for the Queue',
      'Families have camped outside the court for days. Restock the relief wagon and check the queue.',
      'cave',
    ],
  },
  {
    region: 'mistwood',
    level: 39,
    keeper: 'Wynn Grey',
    ruin: 'Lantern House',
    boss: 'Fog Drinker',
    pattern: 'blast',
    title: 'Where the Fog Has a Floor',
    letter:
      'Drop the peg in the harbour at Mistrest. The fog is so thick it should catch it. The shipmaster knows how to walk on it.',
    clues: [
      ['ferryman', 'Learn the harbour crossing from the shipmaster'],
      ['hunt', 'Disperse the veilshade following the crossing'],
      ['deposits', 'Find the lantern spoor at Resource Hollow'],
    ],
    reply:
      'There is a road in the mist. The lamps light for a name spoken backward. Moonwatch keeps the names of the drowned.',
    side: [
      'Wick and Oil',
      'Three lamps went out in a row. Deliver supplies to relight them and inspect the beacon.',
      'beacon',
    ],
  },
  {
    region: 'moonfen',
    level: 40,
    keeper: 'Fara Moon',
    ruin: 'The Tidal Library',
    boss: 'Librarian of Silt',
    pattern: 'lunge',
    title: 'The Book That Breathes',
    letter:
      'The register at Moonwatch has lungs. Its keeper only opens it at low tide, when the ink can breathe.',
    clues: [
      ['healer', 'Ask how to calm the breathing pages'],
      ['camp', 'Decipher the water marks at the camp'],
      ['cave', 'Check the missing leaf at the library'],
    ],
    reply:
      'One leaf is missing. It was cut for a prism to cast a roll call on the clouds. A cutter at Prism Camp can repair it.',
    side: [
      'A Dry Corner',
      'A travelling scribe needs a dry bench. Gather supplies and check the jetty for a spare plank.',
      'port',
    ],
  },
  {
    region: 'crystal_vale',
    level: 41,
    keeper: 'Cerys Dove',
    ruin: 'The Split Archive',
    boss: 'Shard in the Eye',
    pattern: 'arc',
    title: 'A Prism for a Page',
    letter:
      'The cutter has hidden half the prism in a mineral seam. The other half is walking around in a stonekin’s chest.',
    clues: [
      ['deposits', 'Survey the fractured seam at Resource Hollow'],
      ['hunt', 'Recover the second half from a stonekin'],
      ['scout', 'Test the repaired prism with the scout'],
    ],
    reply:
      'When I hold it up to the sun, a village appears. Nobody lives there now. Every name on its doors belongs to someone on the lost fleet.',
    side: [
      'A Miner’s Splint',
      'A cutter fell near the camp. Recover material for a brace and check on the rescue party.',
      'camp',
    ],
  },
  {
    region: 'forgotten_march',
    level: 43,
    keeper: 'Noll Ash',
    ruin: 'The Unmarked House',
    boss: 'Empty Uniform',
    pattern: 'blast',
    title: 'Rooms Kept Ready',
    letter:
      'A crew has been stripping brass nameplates from the doors in Remembrance. Follow the trail before every house loses its family.',
    clues: [
      ['hunt', 'Disarm a nameplate thief'],
      ['veteran', 'Defeat the veteran leading the salvage crew'],
      ['beacon', 'Read the names from the watch beacon'],
    ],
    reply:
      'These were no sailors. They were families fleeing a flood. The fleet was taking them home when the bells called it away.',
    side: [
      'A Table for Two',
      'An old couple asked for their table back. Check the salvage broker’s stock and bring repair material.',
      'merchant',
    ],
  },
  {
    region: 'silver_heath',
    level: 44,
    keeper: 'Tamsin Bright',
    ruin: 'The Silver Weir',
    boss: 'The Unmoored',
    pattern: 'lunge',
    title: 'The Fourth Depth',
    letter:
      'The last mark on the peg measures no sea. It measures the water behind a silver floodgate. Find the person who ordered it closed.',
    clues: [
      ['scout', 'Read the evacuation order with the scout'],
      ['cave', 'Find the keeper’s mark at the Silver Weir'],
      ['veteran', 'Unbind the veilshade guarding the floodgate'],
    ],
    reply:
      'The order bears every keeper’s signature. Even Maren’s. The bells copied the names of the living to keep the dead at sea. There is still time to call them home.',
    side: [
      'A Ferry Without Oars',
      'The last night boat has lost both oars. Bring supplies and check with its captain.',
      'ferryman',
    ],
  },
  {
    region: 'veiled_spires',
    level: 46,
    keeper: 'Elra Flint',
    ruin: 'The Returning Bell',
    boss: 'The Borrowed Voice',
    pattern: 'blast',
    title: 'When the Harbour Answers',
    letter:
      'Nessa’s sister waits at Spirewatch. The bell has been speaking in her voice. Follow the light down the last road and give her back her name.',
    clues: [
      ['beacon', 'Read the fleet’s signal at the watch beacon'],
      ['guardian', 'Silence the Borrowed Voice at the Returning Bell'],
      ['ferryman', 'Have the shipmaster answer the returning fleet'],
    ],
    reply:
      'The harbour is full of boats. I can see my sister on the first one. You can tell Greenvale our spring can sleep now. When the next bell rings, it will be a welcome.',
    side: [
      'One More Lantern',
      'There is always one more ship beyond the mist. Gather material for another light and check the anchorage.',
      'port',
    ],
  },
];

// Local requests use one of three supply sources. A road escort also requires a
// credited hunt. Hides come from the grazing herd rather than a harvestable node.
export const requests: Record<string, [source: 'gather' | 'escort' | 'hide', reply: string]> = {
  amber_coast: [
    'gather',
    'She took her first step without a stick today. The glass has gone to the bottle maker.',
  ],
  elderwood: [
    'hide',
    'Dry blankets for the first time in a month. The whole expedition sends its thanks.',
  ],
  crownspine: [
    'escort',
    'There she is! I can see her lantern halfway down the ridge. She can take the lower path now.',
  ],
  brinebreak: ['gather', 'A little iron on each runner should give us another season on the ice.'],
  whitepine: [
    'escort',
    'The brush is quiet. Our driver can reach the far side before the ice gives way.',
  ],
  rimefen: [
    'hide',
    'The hide makes a good sling. We can carry the sick across without getting anyone wet.',
  ],
  glasspeak: [
    'gather',
    'Each step now has a strip of rough iron. Even the old priest can climb up alone.',
  ],
  ashstrand: ['gather', 'I can hear them unloading already. The new planks held.'],
  embersteppe: ['escort', 'The axle is fixed and the road is clear. Save a seat for me next time.'],
  redroot: ['gather', 'See that fresh leaf? The screen has held up to the worst of the wind.'],
  blackglass: [
    'hide',
    'The healer cut a shade from that hide. He can see again if he keeps away from the glare.',
  ],
  oasis_reach: ['gather', 'The new hook has caught the bucket. We have water again!'],
  windcut: ['hide', 'A leather backing ought to keep the stitching from tearing in the next gale.'],
  saltmarch: [
    'escort',
    'The road is safe. Our second cart reached the first just before the water ran out.',
  ],
  broken_steps: ['gather', 'Good iron. A plumb bob made from this should outlast the stair.'],
  sunsea: ['hide', 'Three more beds under cover. We can move the children out of the sun.'],
  high_saffron: [
    'escort',
    'The bread arrived warm for once. Half the court came out to help us share it.',
  ],
  mistwood: [
    'gather',
    'Three new lamp posts. Watch the light travel between them when the tide comes in.',
  ],
  moonfen: ['gather', 'The scribe has a place to work now. Your name was the first one she wrote.'],
  crystal_vale: ['escort', 'The rescue party got through. Our cutter will walk again by spring.'],
  forgotten_march: [
    'gather',
    'He found the marks his grandchildren carved under the table. This is the right one.',
  ],
  silver_heath: [
    'gather',
    'The captain says you can name the boat. I would name it for the old one.',
  ],
  veiled_spires: [
    'hide',
    'One more light, one more ship. The leather keeps the flame steady in this wind.',
  ],
};
