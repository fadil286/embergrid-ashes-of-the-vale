// Embergrid — Ashes of the Vale: classes, terrain and the three battles.
// Everything original: names, numbers and maps were invented for this game.

export const COLS = 12;
export const ROWS = 9;
export const TILE = 64;

// Terrain codes used by the maps below.
//   .  meadow        cost 1
//   T  forest        cost 2, +2 DEF, attackers suffer -15 hit
//   ^  hill          cost 2, +1 DEF, ranged units gain +1 max range
//   R  ruins         cost 2, +3 DEF
//   ~  river         impassable
//   =  bridge / road cost 1
//   *  ember shrine  cost 1, +2 ATK while standing on it
export const TERRAIN = {
  '.': { name: 'Meadow', cost: 1, def: 0, evade: 0 },
  'T': { name: 'Forest', cost: 2, def: 2, evade: 15 },
  '^': { name: 'Hill', cost: 2, def: 1, evade: 5 },
  'R': { name: 'Ruins', cost: 2, def: 3, evade: 10 },
  '~': { name: 'River', cost: Infinity, def: 0, evade: 0 },
  '=': { name: 'Bridge', cost: 1, def: 0, evade: 0 },
  '*': { name: 'Ember Shrine', cost: 1, def: 1, evade: 0, atkBonus: 2 },
};

// Unit classes: heroes on the left of the vale, the ash-host on the right.
// range is [min, max] in Manhattan tiles; spd decides the turn order.
export const CLASSES = {
  knight: {
    label: 'Knight', face: '🛡️', hp: 34, atk: 11, def: 5, move: 4, range: [1, 1], spd: 5,
    ability: { name: 'Shield Bash', desc: 'Heavy blow that stuns the target for a turn.', cooldown: 3 },
    blurb: 'Armoured wall of the party. Holds bridges and chokepoints.',
  },
  archer: {
    label: 'Archer', face: '🏹', hp: 24, atk: 10, def: 2, move: 5, range: [2, 3], spd: 8,
    ability: { name: 'Piercing Volley', desc: 'Hits the target and the enemy behind it.', cooldown: 3 },
    blurb: 'Long bow, longer patience. Deadly from a hilltop.',
  },
  mage: {
    label: 'Ember Mage', face: '🔥', hp: 22, atk: 13, def: 1, move: 4, range: [2, 3], spd: 6,
    ability: { name: 'Ember Nova', desc: 'Fire bursts over the target and its neighbours.', cooldown: 4 },
    blurb: 'Glass cannon. One nova can end a clustered fight.',
  },
  healer: {
    label: 'Vale Healer', face: '✨', hp: 25, atk: 7, def: 2, move: 5, range: [1, 2], spd: 7, heals: true,
    ability: { name: 'Radiant Mend', desc: 'Heals the target ally and allies beside them.', cooldown: 3 },
    blurb: 'Keeps the line alive. Her staff mends instead of wounds.',
  },
  goblin: {
    label: 'Goblin Skirmisher', face: '👺', hp: 18, atk: 8, def: 1, move: 6, range: [1, 1], spd: 9,
    ability: { name: 'Cheap Shot', desc: 'Fast, spiteful, surprisingly accurate.', cooldown: 3 },
    blurb: 'Quick feet, quicker knife. Loves a wounded target.',
  },
  orc: {
    label: 'Orc Brute', face: '👹', hp: 36, atk: 12, def: 4, move: 4, range: [1, 1], spd: 4,
    ability: { name: 'Crushing Swing', desc: 'A huge overhead axe blow.', cooldown: 3 },
    blurb: 'Slow, enormous, and very hard to move.',
  },
  shaman: {
    label: 'Ash Shaman', face: '💀', hp: 21, atk: 11, def: 1, move: 4, range: [2, 3], spd: 6,
    ability: { name: 'Cinder Hex', desc: 'Burning curse that ignores terrain defence.', cooldown: 3 },
    blurb: 'Throws cinders from the back rank. Kill him early.',
  },
  chief: {
    label: 'Ash-Chief Ghorza', face: '👑', hp: 52, atk: 14, def: 5, move: 4, range: [1, 2], spd: 5,
    ability: { name: 'War Roar', desc: 'A shockwave around the chief.', cooldown: 3 },
    blurb: 'The voice that burned the vale. End this.',
  },
};

export const HEROES = [
  { cls: 'knight', name: 'Bram' },
  { cls: 'archer', name: 'Lina' },
  { cls: 'mage', name: 'Orin' },
  { cls: 'healer', name: 'Mira' },
];

// Three hand-built battles. Enemy entries are [class, name, x, y].
export const BATTLES = [
  {
    name: 'Battle 1 — The Vale Bridge',
    objective: 'Cross the river and defeat the raiding party (5 enemies).',
    map: [
      '..T...~~..T.',
      '.T....~~....',
      '....T.~~.T..',
      '..^...~~....',
      '......==..^.',
      '.T....~~....',
      '....R.~~.T..',
      '..T...~~....',
      '.....T~~..R.',
    ],
    heroes: [[1, 4], [1, 2], [0, 6], [0, 4]],
    enemies: [
      ['goblin', 'Snag', 9, 3], ['goblin', 'Pik', 10, 5], ['orc', 'Mugro', 9, 4],
      ['shaman', 'Vess', 11, 2], ['goblin', 'Rill', 8, 6],
    ],
  },
  {
    name: 'Battle 2 — Ashen Ruins',
    objective: 'Clear the ruined temple. Ruins grant +3 DEF — fight from cover.',
    map: [
      '.T..R....T..',
      '..R....R....',
      '.T..^^...R..',
      '....^^..T...',
      '..R....*....',
      '....T....R..',
      '.R...^^.....',
      '..T..^^..T..',
      '....R....R..',
    ],
    heroes: [[1, 4], [0, 2], [1, 6], [0, 4]],
    enemies: [
      ['orc', 'Durg', 8, 4], ['goblin', 'Snag', 9, 2], ['goblin', 'Yek', 9, 6],
      ['shaman', 'Vess', 11, 4], ['orc', 'Harg', 10, 7], ['goblin', 'Pik', 7, 1],
    ],
  },
  {
    name: 'Battle 3 — The Ember Shrine',
    objective: 'Defeat Ash-Chief Ghorza. Shrine: +2 ATK.',
    map: [
      'T....^^....T',
      '..T......T..',
      '....R..R....',
      '.^........^.',
      '.....*......',
      '.^........^.',
      '....R..R....',
      '..T......T..',
      'T....^^....T',
    ],
    heroes: [[1, 4], [1, 2], [0, 6], [0, 4]],
    enemies: [
      ['chief', 'Ghorza', 10, 4], ['orc', 'Mugro', 9, 3], ['orc', 'Durg', 9, 5],
      ['shaman', 'Vess', 11, 2], ['shaman', 'Ashka', 11, 6],
      ['goblin', 'Snag', 8, 1], ['goblin', 'Yek', 8, 7],
    ],
  },
];

export const HELP_TEXT = [
  'Each round every unit acts once, fastest first — watch the turn order.',
  'On a hero turn: click a blue tile to move (forest, hills and ruins cost 2),',
  'then Attack, use the Ability, or Wait. Red tiles are attack range.',
  'Terrain matters: forest +2 DEF and -15 hit, ruins +3 DEF, hills extend',
  'ranged reach by 1, the ember shrine adds +2 ATK. Rivers block movement.',
  'Flanking: attack a foe with an ally beside it for +10 hit and +2 damage.',
  'Defenders counterattack if you end inside their range. Mira heals allies.',
  'Win by defeating every enemy. Lose if the whole party falls. Three battles.',
];
