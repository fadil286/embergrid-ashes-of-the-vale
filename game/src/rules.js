// Embergrid rules: movement flood-fill, ranges, damage forecast, enemy AI.
// Pure functions over the battle state — no DOM, no rendering.

import { COLS, ROWS, TERRAIN, CLASSES, HEROES, BATTLES } from './config.js';

export const key = (x, y) => x + ',' + y;
export const inside = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const alive = (u) => u.hp > 0;

// Small deterministic RNG so battles (and screenshots) are reproducible.
export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeUnit(id, cls, name, side, x, y) {
  const c = CLASSES[cls];
  return {
    id, cls, name, side, x, y,
    hp: c.hp, maxHp: c.hp, atk: c.atk, def: c.def, move: c.move,
    range: c.range, spd: c.spd, heals: !!c.heals,
    cooldown: 0, stunned: false, movedFrom: null,
  };
}

// Build a fresh battle: units, initiative queue, log and counters.
export function createBattle(level, seed) {
  const spec = BATTLES[level];
  const units = [];
  HEROES.forEach((h, i) => {
    const [x, y] = spec.heroes[i];
    units.push(makeUnit('h' + i, h.cls, h.name, 'hero', x, y));
  });
  spec.enemies.forEach(([cls, name, x, y], i) => {
    units.push(makeUnit('e' + i, cls, name, 'enemy', x, y));
  });
  const state = {
    level, spec, units, rng: makeRng(seed ?? (1234 + level * 777)),
    round: 1, queue: [], turnPos: 0, phase: 'player', mode: 'move',
    cursor: { x: 1, y: 4 }, hover: null, floaters: [], projectiles: [],
    log: [], kills: 0, damageDealt: 0, healsDone: 0, over: null,
  };
  startRound(state);
  return state;
}

// Initiative: every living unit once per round, fastest first;
// heroes win ties so the player always opens a fresh round.
export function startRound(state) {
  state.queue = state.units.filter(alive)
    .sort((a, b) => b.spd - a.spd || (a.side === b.side ? a.id.localeCompare(b.id) : a.side === 'hero' ? -1 : 1))
    .map((u) => u.id);
  state.turnPos = 0;
}

export const unitById = (state, id) => state.units.find((u) => u.id === id);
export const activeUnit = (state) => unitById(state, state.queue[state.turnPos]);
export const unitAt = (state, x, y) => state.units.find((u) => alive(u) && u.x === x && u.y === y);
export const terrainAt = (state, x, y) => TERRAIN[state.spec.map[y][x]];
export const heroesAlive = (state) => state.units.filter((u) => u.side === 'hero' && alive(u));
export const enemiesAlive = (state) => state.units.filter((u) => u.side === 'enemy' && alive(u));

// Dijkstra flood-fill of every tile the unit can reach this turn,
// honouring terrain cost and blocking bodies. Returns Map key -> {x,y,cost,path}.
export function reachableTiles(state, unit) {
  const best = new Map();
  const start = { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] };
  best.set(key(unit.x, unit.y), start);
  const frontier = [start];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inside(nx, ny)) continue;
      const step = terrainAt(state, nx, ny).cost;
      if (!Number.isFinite(step)) continue;
      const blocker = unitAt(state, nx, ny);
      if (blocker && blocker.id !== unit.id) continue;
      const cost = cur.cost + step;
      if (cost > unit.move) continue;
      const k = key(nx, ny);
      if (best.has(k) && best.get(k).cost <= cost) continue;
      const node = { x: nx, y: ny, cost, path: [...cur.path, { x: nx, y: ny }] };
      best.set(k, node);
      frontier.push(node);
    }
  }
  return best;
}

// Effective [min, max] range: hills extend ranged reach by one tile.
export function effectiveRange(state, unit, from = unit) {
  const [lo, hi] = unit.range;
  const hillBonus = hi > 1 && state.spec.map[from.y][from.x] === '^' ? 1 : 0;
  return [lo, hi + hillBonus];
}

export function inRange(state, unit, target, from = unit) {
  const [lo, hi] = effectiveRange(state, unit, from);
  const d = Math.abs(from.x - target.x) + Math.abs(from.y - target.y);
  return d >= lo && d <= hi;
}

// Every tile the unit could attack from where it stands (for the red overlay).
export function attackTiles(state, unit) {
  const [lo, hi] = effectiveRange(state, unit);
  const tiles = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const d = Math.abs(unit.x - x) + Math.abs(unit.y - y);
    if (d >= lo && d <= hi) tiles.push({ x, y });
  }
  return tiles;
}

// Flanking: an ally of the attacker standing beside the defender.
export function isFlanked(state, attacker, defender) {
  return state.units.some((u) => alive(u) && u.side === attacker.side && u.id !== attacker.id
    && Math.abs(u.x - defender.x) + Math.abs(u.y - defender.y) === 1);
}

// The forecast panel and the resolver share this, so the preview never lies.
export function forecast(state, attacker, defender, opts = {}) {
  const ground = terrainAt(state, defender.x, defender.y);
  const shrine = terrainAt(state, attacker.x, attacker.y).atkBonus || 0;
  const flank = isFlanked(state, attacker, defender);
  const pierce = opts.ignoreTerrain ? 0 : ground.def;
  const dmg = Math.max(1, attacker.atk + shrine + (flank ? 2 : 0) + (opts.bonus || 0) - defender.def - pierce);
  const hit = Math.max(35, Math.min(100, 92 - ground.evade + (flank ? 10 : 0)));
  const counter = alive(defender) && !defender.heals && inRange(state, defender, attacker)
    ? Math.max(1, Math.round((defender.atk - attacker.def - terrainAt(state, attacker.x, attacker.y).def) / 2))
    : 0;
  return { dmg, hit, flank, counter, terrain: ground.name, terrainDef: pierce, shrine };
}

export function healAmount(healer) {
  return 10 + Math.floor(healer.atk / 2);
}

// Targets the active unit may pick right now, per mode.
export function legalTargets(state, unit, mode) {
  if (mode === 'ability' && unit.cls === 'healer') {
    return heroesAlive(state).filter((u) => u.id !== unit.id && inRange(state, unit, u) && u.hp < u.maxHp);
  }
  if (unit.heals && mode === 'attack') {
    return heroesAlive(state).filter((u) => u.id !== unit.id && inRange(state, unit, u) && u.hp < u.maxHp);
  }
  const foes = unit.side === 'hero' ? enemiesAlive(state) : heroesAlive(state);
  return foes.filter((u) => inRange(state, unit, u));
}

export function checkBattleEnd(state) {
  if (enemiesAlive(state).length === 0) state.over = 'win';
  else if (heroesAlive(state).length === 0) state.over = 'lose';
  return state.over;
}

// --- Enemy AI -------------------------------------------------------------
// Score every (destination, target) pair: prefer kills, wounded heroes,
// the healer, cover, and not standing where three heroes can reply.
export function planEnemyTurn(state, unit) {
  const reach = reachableTiles(state, unit);
  let best = null;
  for (const dest of reach.values()) {
    const probe = { ...unit, x: dest.x, y: dest.y };
    const ground = terrainAt(state, dest.x, dest.y);
    for (const hero of heroesAlive(state)) {
      if (!inRange(state, probe, hero, probe)) continue;
      const f = forecast(state, probe, hero);
      let score = f.dmg * (f.hit / 100) * 10;
      if (f.dmg >= hero.hp) score += 500;                    // finish them
      if (hero.cls === 'healer') score += 60;                // silence the healer
      if (hero.cls === 'mage') score += 35;
      score += (1 - hero.hp / hero.maxHp) * 40;              // focus the wounded
      score += ground.def * 9 + ground.evade * 0.4;          // fight from cover
      score -= f.counter * 6;                                // fear the reply
      score -= dest.cost;                                    // small laziness bias
      if (!best || score > best.score) best = { dest, target: hero, score };
    }
  }
  if (best) return best;
  // Nobody in reach: advance toward the nearest hero, preferring cover.
  const heroes = heroesAlive(state);
  let dest = { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] };
  let bestScore = -Infinity;
  for (const cand of reach.values()) {
    const nearest = Math.min(...heroes.map((h) => Math.abs(h.x - cand.x) + Math.abs(h.y - cand.y)));
    const ground = terrainAt(state, cand.x, cand.y);
    const score = -nearest * 10 + ground.def * 6 + ground.evade * 0.3;
    if (score > bestScore) { bestScore = score; dest = cand; }
  }
  return { dest, target: null, score: bestScore };
}
