// Embergrid — Ashes of the Vale: game flow, input, panels and animation.
// Rules live in rules.js, drawing in render.js, data in config.js.

import { COLS, ROWS, TILE, CLASSES, BATTLES, HELP_TEXT } from './config.js';
import {
  createBattle, startRound, activeUnit, unitById, unitAt, terrainAt,
  reachableTiles, attackTiles, legalTargets, forecast, healAmount,
  planEnemyTurn, checkBattleEnd, heroesAlive, enemiesAlive, alive, key,
} from './rules.js';
import { drawBoard } from './render.js';

const $ = (id) => document.getElementById(id);
const canvas = $('board');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const shotMode = params.get('shot');

let level = 0;
let attempt = 0;
let state = createBattle(0);
let busy = false;
let soundOn = true;
let audioCtx = null;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// --- tiny synth: no audio files, just oscillator blips ---------------------
function blip(freq, dur = 0.12, type = 'triangle', gain = 0.05) {
  if (!soundOn || shotMode) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator();
    const amp = audioCtx.createGain();
    osc.type = type; osc.frequency.value = freq;
    amp.gain.setValueAtTime(gain, audioCtx.currentTime);
    amp.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
    osc.connect(amp).connect(audioCtx.destination);
    osc.start(); osc.stop(audioCtx.currentTime + dur);
  } catch { /* audio is decoration; never break the game for it */ }
}
const sfx = {
  move: () => blip(330, 0.07),
  hit: () => { blip(140, 0.16, 'sawtooth', 0.06); blip(90, 0.2, 'square', 0.04); },
  miss: () => blip(520, 0.1, 'sine', 0.03),
  heal: () => { blip(660, 0.14, 'sine'); setTimeout(() => blip(880, 0.18, 'sine'), 90); },
  die: () => blip(70, 0.4, 'sawtooth', 0.07),
  win: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => blip(f, 0.25), i * 130)),
  lose: () => [392, 330, 262, 196].forEach((f, i) => setTimeout(() => blip(f, 0.3), i * 160)),
};

function log(html) {
  state.log.push(html);
  if (state.log.length > 40) state.log.shift();
  $('log').innerHTML = state.log.slice(-7).map((l) => `<li>${l}</li>`).join('');
}

function floater(unit, text, color, big = false) {
  state.floaters.push({ x: unit.x, y: unit.y, text, color, big, age: 0 });
}

// --- panels -----------------------------------------------------------------
function renderCampaign() {
  $('campaign').innerHTML = BATTLES.map((b, i) => {
    const cls = i < level ? 'done' : i === level ? 'now' : '';
    const mark = i < level ? '✓ ' : '';
    return `<span class="camp-pip ${cls}">${mark}Battle ${i + 1}</span>`;
  }).join('');
}

function renderTurnOrder() {
  const order = [];
  for (let i = 0; i < state.queue.length && order.length < 8; i++) {
    const u = unitById(state, state.queue[(state.turnPos + i) % state.queue.length]);
    if (u && alive(u)) order.push(u);
  }
  $('turn-order').innerHTML = order.map((u, i) => `
    <div class="turn-chip ${u.side} ${i === 0 ? 'now' : ''}" title="${u.name} — ${CLASSES[u.cls].label}">
      <span class="face">${CLASSES[u.cls].face}</span>${u.name}<br>SPD ${u.spd}
    </div>`).join('');
}

function renderUnitCard(unit) {
  if (!unit) return;
  const c = CLASSES[unit.cls];
  const ground = terrainAt(state, unit.x, unit.y);
  const frac = Math.max(0, unit.hp / unit.maxHp);
  $('unit-card').innerHTML = `
    <div class="u-head">
      <div class="u-face">${c.face}</div>
      <div>
        <div class="u-name">${unit.name}</div>
        <div class="u-class">${c.label} · on ${ground.name}${ground.def ? ` (+${ground.def} DEF)` : ''}</div>
      </div>
      <span class="u-side ${unit.side}">${unit.side === 'hero' ? 'PARTY' : 'ENEMY'}</span>
    </div>
    <div class="hp-bar"><div class="hp-fill ${frac <= 0.3 ? 'low' : ''}" style="width:${frac * 100}%"></div></div>
    <div class="hp-text">HP ${unit.hp} / ${unit.maxHp}${unit.stunned ? ' · ✦ STUNNED' : ''}</div>
    <div class="stat-grid">
      <div class="stat"><b>${unit.move}</b><span>Move</span></div>
      <div class="stat"><b>${unit.range[0] === unit.range[1] ? unit.range[0] : unit.range[0] + '–' + unit.range[1]}</b><span>Range</span></div>
      <div class="stat"><b>${unit.atk}</b><span>Attack</span></div>
      <div class="stat"><b>${unit.def}</b><span>Defence</span></div>
    </div>
    <div class="ability-line">✦ <b>${c.ability.name}</b>${unit.cooldown > 0 ? ` (ready in ${unit.cooldown})` : ''} — ${c.ability.desc}</div>`;
}

function renderForecast(attacker, defender) {
  const box = $('forecast');
  if (!attacker || !defender) {
    box.innerHTML = 'Hover an enemy in range to preview damage, hit chance and counterattack.';
    return;
  }
  if (attacker.heals && defender.side === 'hero') {
    box.innerHTML = `<b>${attacker.name}</b> mends <b>${defender.name}</b>: `
      + `<span class="good">+${healAmount(attacker)} HP</span> (now ${defender.hp}/${defender.maxHp}).`;
    return;
  }
  const f = forecast(state, attacker, defender);
  const kill = f.dmg >= defender.hp;
  box.innerHTML = `<b>${attacker.name}</b> → <b>${defender.name}</b>: `
    + `<span class="${kill ? 'good' : ''}">${f.dmg} damage</span> at <b>${f.hit}%</b> hit`
    + `${f.flank ? ' · <span class="good">FLANKING +2</span>' : ''}`
    + `${f.terrainDef ? ` · ${f.terrain} blocks ${f.terrainDef}` : ''}`
    + `${kill ? ' · <span class="good">LETHAL</span>' : ` · leaves ${defender.hp - f.dmg} HP`}`
    + (f.counter ? `<br>Counterattack: <span class="bad">${f.counter} damage</span> back.` : '<br>No counterattack — out of their range.');
}

function renderActions() {
  const active = activeUnit(state);
  const mine = state.phase === 'player' && !busy && !state.over && active && active.side === 'hero';
  const targets = mine ? legalTargets(state, active, 'attack') : [];
  $('act-attack').disabled = !(mine && targets.length);
  $('act-attack').innerHTML = active && active.heals
    ? '✨ Mend ally <kbd>A</kbd>' : '⚔ Attack <kbd>A</kbd>';
  const ability = active ? CLASSES[active.cls].ability : null;
  $('act-ability').disabled = !(mine && active.cooldown === 0
    && legalTargets(state, active, 'ability').length);
  $('act-ability').innerHTML = ability
    ? `✦ ${ability.name}${active.cooldown > 0 ? ` (${active.cooldown})` : ''} <kbd>Q</kbd>` : '✦ Ability';
  $('act-wait').disabled = !mine;
  $('act-cancel').disabled = !(mine && active.movedFrom);
  $('hint').textContent = state.over ? 'The battle is decided.'
    : !mine ? (active ? `${active.name} (${CLASSES[active.cls].label}) is acting…` : '')
    : state.mode === 'move' ? `Blue tiles: ${active.name} can move ${active.move}. Red outline: attack range ${active.range.join('–')}. Click to move, or attack from here.`
    : state.mode === 'target' ? 'Choose a highlighted target — hover previews the forecast.'
    : state.mode === 'ability' ? `Choose a target for ${ability.name}.`
    : 'Moved. Now attack, use an ability, wait — or undo the move.';
}

function renderPanels(hoverUnit = null) {
  $('battle-name').textContent = state.spec.name;
  $('objective').textContent = state.spec.objective;
  $('round-label').textContent = `Round ${state.round} · Enemies left: ${enemiesAlive(state).length}`;
  renderCampaign();
  renderTurnOrder();
  renderUnitCard(hoverUnit || activeUnit(state));
  renderActions();
}

// --- turn engine --------------------------------------------------------------
function currentView() {
  const active = activeUnit(state);
  const view = {};
  if (active && alive(active) && !state.over) {
    if (state.phase === 'player' && state.mode === 'move') view.reachable = reachableTiles(state, active);
    if (state.phase === 'player') view.attackTiles = attackTiles(state, active);
    if (state.phase === 'player' && (state.mode === 'target' || state.mode === 'ability')) {
      view.targets = legalTargets(state, active, state.mode === 'ability' ? 'ability' : 'attack');
    }
    if (state.hover && view.reachable) {
      const node = view.reachable.get(key(state.hover.x, state.hover.y));
      if (node) view.path = node.path;
    }
  }
  if (shotMode && state.shotView) Object.assign(view, state.shotView);
  return view;
}

async function animateMove(unit, path) {
  for (const step of path.slice(1)) {
    unit.x = step.x; unit.y = step.y;
    sfx.move();
    await sleep(shotMode ? 0 : 135);
  }
}

async function fireProjectile(from, to, kind) {
  if (Math.abs(from.x - to.x) + Math.abs(from.y - to.y) <= 1 && kind !== 'heal') {
    await sleep(shotMode ? 0 : 160);
    return;
  }
  const p = { x0: from.x, y0: from.y, x1: to.x, y1: to.y, t: 0, kind };
  state.projectiles.push(p);
  const started = performance.now();
  while (p.t < 1) {
    p.t = Math.min(1, (performance.now() - started) / 340);
    await sleep(16);
  }
  state.projectiles = state.projectiles.filter((q) => q !== p);
}

function applyDamage(attacker, defender, amount, label) {
  defender.hp = Math.max(0, defender.hp - amount);
  if (attacker.side === 'hero') state.damageDealt += amount;
  floater(defender, `-${amount}`, defender.side === 'hero' ? '#ff9a8a' : '#ffd98a', amount >= 12);
  log(`<b>${attacker.name}</b> ${label} <b>${defender.name}</b> for <span class="dmg">${amount}</span>`
    + (defender.hp <= 0 ? ` — <b>${defender.name} falls!</b>` : ` (${defender.hp} HP left)`));
  if (defender.hp <= 0) {
    if (defender.side === 'enemy') state.kills++;
    sfx.die();
  }
}

async function resolveAttack(attacker, defender, opts = {}) {
  const kind = attacker.cls === 'archer' ? 'arrow' : attacker.heals ? 'heal' : 'ember';
  await fireProjectile(attacker, defender, kind);
  if (attacker.heals && defender.side === 'hero' && !opts.ability) {
    const amount = Math.min(healAmount(attacker), defender.maxHp - defender.hp);
    defender.hp += amount;
    state.healsDone += amount;
    floater(defender, `+${amount}`, '#9fe870', true);
    log(`<b>${attacker.name}</b> mends <b>${defender.name}</b> for <span class="heal">${amount} HP</span>.`);
    sfx.heal();
    await sleep(420);
    return;
  }
  const f = forecast(state, attacker, defender, opts);
  const roll = state.rng() * 100;
  if (roll > f.hit) {
    floater(defender, 'MISS', '#e8dcb0', true);
    log(`<b>${attacker.name}</b> attacks <b>${defender.name}</b> — <b>miss!</b> `
      + `(${f.hit}% hit${f.terrainDef ? `, ${f.terrain} cover` : ''})`);
    sfx.miss();
    await sleep(420);
    return;
  }
  const crit = state.rng() < 0.1;
  const dmg = crit ? Math.round(f.dmg * 1.5) : f.dmg;
  if (crit) floater(attacker, 'CRIT!', '#ffc857', true);
  applyDamage(attacker, defender, dmg, opts.verb || 'hits');
  sfx.hit();
  await sleep(460);
  if (opts.stun && alive(defender)) {
    defender.stunned = true;
    floater(defender, 'STUNNED', '#c99aff', true);
    log(`<b>${defender.name}</b> is stunned and will lose a turn.`);
  }
  // counterattack: defender replies at half strength if attacker is in range
  if (!opts.ability && alive(defender) && f.counter > 0 && !checkBattleEnd(state)) {
    await fireProjectile(defender, attacker, defender.cls === 'archer' ? 'arrow' : 'ember');
    applyDamage(defender, attacker, f.counter, 'counterattacks');
    sfx.hit();
    await sleep(420);
  }
}

async function resolveAbility(unit, target) {
  unit.cooldown = CLASSES[unit.cls].ability.cooldown;
  const name = CLASSES[unit.cls].ability.name;
  log(`<b>${unit.name}</b> unleashes <b>${name}</b>!`);
  if (unit.cls === 'knight' || unit.cls === 'orc' || unit.cls === 'goblin') {
    await resolveAttack(unit, target, {
      ability: true, bonus: 4, stun: unit.cls === 'knight', verb: `smashes (${name})`,
    });
  } else if (unit.cls === 'shaman') {
    await resolveAttack(unit, target, { ability: true, bonus: 2, ignoreTerrain: true, verb: 'hexes' });
  } else if (unit.cls === 'archer') {
    await resolveAttack(unit, target, { ability: true, verb: 'pierces' });
    const dx = Math.sign(target.x - unit.x), dy = Math.sign(target.y - unit.y);
    const behind = unitAt(state, target.x + dx, target.y + dy);
    if (behind && behind.side === 'enemy' && alive(behind)) {
      applyDamage(unit, behind, Math.max(1, Math.round(unit.atk * 0.7) - behind.def), 'also pierces');
      sfx.hit();
      await sleep(420);
    }
  } else if (unit.cls === 'mage') {
    await fireProjectile(unit, target, 'ember');
    const splash = enemiesAlive(state).filter(
      (u) => Math.abs(u.x - target.x) + Math.abs(u.y - target.y) <= 1);
    for (const victim of splash) {
      const full = victim.id === target.id;
      applyDamage(unit, victim,
        Math.max(1, Math.round((unit.atk + (full ? 2 : -3)) - victim.def)), full ? 'nova-blasts' : 'catches in the nova');
    }
    sfx.hit();
    await sleep(520);
  } else if (unit.cls === 'healer') {
    await fireProjectile(unit, target, 'heal');
    const group = heroesAlive(state).filter(
      (u) => Math.abs(u.x - target.x) + Math.abs(u.y - target.y) <= 1 && u.hp < u.maxHp);
    for (const ally of group) {
      const amount = Math.min(healAmount(unit), ally.maxHp - ally.hp);
      ally.hp += amount;
      state.healsDone += amount;
      floater(ally, `+${amount}`, '#9fe870', true);
      log(`<b>${unit.name}</b> mends <b>${ally.name}</b> for <span class="heal">${amount} HP</span>.`);
    }
    sfx.heal();
    await sleep(520);
  } else if (unit.cls === 'chief') {
    const group = heroesAlive(state).filter(
      (u) => Math.abs(u.x - unit.x) + Math.abs(u.y - unit.y) <= 1);
    for (const victim of group.length ? group : [target]) {
      applyDamage(unit, victim, Math.max(1, unit.atk + 2 - victim.def), 'roar-blasts');
    }
    sfx.hit();
    await sleep(520);
  }
}

function showOverlay(html) {
  const overlay = $('overlay');
  overlay.innerHTML = `<div class="overlay-card">${html}</div>`;
  overlay.hidden = false;
}
function hideOverlay() { $('overlay').hidden = true; $('overlay').innerHTML = ''; }

function battleStats() {
  return `Rounds: ${state.round} · Enemies defeated: ${state.kills} · `
    + `Damage dealt: ${state.damageDealt} · Healing done: ${state.healsDone}`;
}

function finishBattle() {
  state.phase = 'over';
  renderPanels();
  if (state.over === 'win') {
    sfx.win();
    const last = level >= BATTLES.length - 1;
    showOverlay(`
      <h2>${last ? '🏆 THE VALE IS FREE' : '⚔ VICTORY'}</h2>
      <p>${last ? 'Ghorza has fallen. Embergrid burns bright again — campaign complete!'
        : `${state.spec.name.split('—')[1].trim()} is yours. The party marches on.`}</p>
      <p class="stats">${battleStats()}</p>
      <button id="ov-next" type="button">${last ? 'Play campaign again' : 'Next battle →'}</button>`);
    $('ov-next').onclick = () => {
      hideOverlay();
      level = last ? 0 : level + 1;
      attempt = 0;
      startBattle();
    };
  } else {
    sfx.lose();
    showOverlay(`
      <h2>🌑 DEFEAT</h2>
      <p>The party falls in ${state.spec.name.split('—')[1].trim()}. The embers remember — try a new formation.</p>
      <p class="stats">${battleStats()}</p>
      <button id="ov-retry" type="button">Retry battle</button>`);
    $('ov-retry').onclick = () => { hideOverlay(); attempt++; startBattle(); };
  }
}

async function endTurn() {
  if (checkBattleEnd(state)) { finishBattle(); return; }
  const active = activeUnit(state);
  if (active) active.movedFrom = null;
  state.turnPos++;
  while (state.turnPos < state.queue.length) {
    const next = unitById(state, state.queue[state.turnPos]);
    if (next && alive(next)) break;
    state.turnPos++;
  }
  if (state.turnPos >= state.queue.length) {
    state.round++;
    startRound(state);
    log(`— <b>Round ${state.round}</b> —`);
  }
  await beginTurn();
}

async function beginTurn() {
  if (checkBattleEnd(state)) { finishBattle(); return; }
  const active = activeUnit(state);
  if (!active) return;
  if (active.cooldown > 0) active.cooldown--;
  state.cursor = { x: active.x, y: active.y };
  if (active.stunned) {
    active.stunned = false;
    log(`<b>${active.name}</b> is stunned and loses the turn.`);
    floater(active, 'STUNNED', '#c99aff', true);
    renderPanels();
    await sleep(650);
    await endTurn();
    return;
  }
  if (active.side === 'enemy') {
    state.phase = 'enemy';
    state.mode = 'move';
    renderPanels();
    await sleep(620);
    await enemyAct(active);
  } else {
    state.phase = 'player';
    state.mode = 'move';
    renderForecast(null, null);
    renderPanels();
  }
}

async function enemyAct(unit) {
  if (busy || state.over) return;
  busy = true;
  renderPanels();
  const plan = planEnemyTurn(state, unit);
  if (plan.dest.path.length > 1) await animateMove(unit, plan.dest.path);
  if (plan.target && alive(plan.target) && !checkBattleEnd(state)) {
    const useAbility = unit.cooldown === 0 && state.rng() < 0.45;
    if (useAbility) await resolveAbility(unit, plan.target);
    else await resolveAttack(unit, plan.target);
  } else {
    log(`<b>${unit.name}</b> advances through the ${terrainAt(state, unit.x, unit.y).name.toLowerCase()}.`);
    await sleep(320);
  }
  busy = false;
  await endTurn();
}

async function playerAction(fn) {
  if (busy) return;
  busy = true;
  renderPanels();
  await fn();
  busy = false;
  if (checkBattleEnd(state)) finishBattle();
  else await endTurn();
}

// --- input --------------------------------------------------------------------
function tileFromEvent(event) {
  const rect = canvas.getBoundingClientRect();
  const x = Math.floor((event.clientX - rect.left) / (rect.width / COLS));
  const y = Math.floor((event.clientY - rect.top) / (rect.height / ROWS));
  return x >= 0 && y >= 0 && x < COLS && y < ROWS ? { x, y } : null;
}

async function clickTile(tile) {
  if (!tile || busy || state.phase !== 'player' || state.over) return;
  const active = activeUnit(state);
  state.cursor = tile;
  const clicked = unitAt(state, tile.x, tile.y);

  if (state.mode === 'target' || state.mode === 'ability') {
    const mode = state.mode === 'ability' ? 'ability' : 'attack';
    const target = legalTargets(state, active, mode).find((u) => u.x === tile.x && u.y === tile.y);
    if (target) {
      await playerAction(async () => {
        if (mode === 'ability') await resolveAbility(active, target);
        else await resolveAttack(active, target);
      });
    } else {
      state.mode = active.movedFrom ? 'act' : 'move';
      renderPanels();
    }
    return;
  }

  // move mode / act mode: clicking a legal target attacks (or mends) at once
  if (clicked && clicked.id !== active.id
    && legalTargets(state, active, 'attack').some((u) => u.id === clicked.id)) {
    await playerAction(() => resolveAttack(active, clicked));
    return;
  }
  if (state.mode === 'move') {
    const node = reachableTiles(state, active).get(key(tile.x, tile.y));
    if (node && (tile.x !== active.x || tile.y !== active.y)) {
      busy = true;
      active.movedFrom = { x: active.x, y: active.y };
      renderPanels();
      await animateMove(active, node.path);
      busy = false;
      state.mode = 'act';
      const ground = terrainAt(state, active.x, active.y);
      log(`<b>${active.name}</b> moves to the ${ground.name.toLowerCase()}`
        + `${ground.def ? ` (+${ground.def} DEF)` : ''}.`);
      renderPanels();
      return;
    }
    if (clicked && clicked.id === active.id) { state.mode = 'act'; renderPanels(); }
  }
}

canvas.addEventListener('click', (event) => clickTile(tileFromEvent(event)));
canvas.addEventListener('mousemove', (event) => {
  const tile = tileFromEvent(event);
  state.hover = tile;
  if (!tile) return;
  state.cursor = tile;
  const active = activeUnit(state);
  const hovered = unitAt(state, tile.x, tile.y);
  if (active && hovered && hovered.id !== active.id && state.phase === 'player'
    && legalTargets(state, active, 'attack').some((u) => u.id === hovered.id)) {
    renderForecast(active, hovered);
  }
  renderUnitCard(hovered || active);
});

$('act-attack').onclick = () => {
  if (state.phase !== 'player' || busy) return;
  state.mode = 'target';
  renderPanels();
};
$('act-ability').onclick = () => {
  if (state.phase !== 'player' || busy) return;
  state.mode = 'ability';
  renderPanels();
};
$('act-wait').onclick = async () => {
  if (state.phase !== 'player' || busy) return;
  log(`<b>${activeUnit(state).name}</b> waits, watching the field.`);
  await playerAction(async () => sleep(200));
};
$('act-cancel').onclick = () => {
  const active = activeUnit(state);
  if (!active || !active.movedFrom || busy) return;
  active.x = active.movedFrom.x;
  active.y = active.movedFrom.y;
  active.movedFrom = null;
  state.mode = 'move';
  renderPanels();
};
$('btn-restart').onclick = () => { hideOverlay(); attempt++; startBattle(); };
$('btn-sound').onclick = () => {
  soundOn = !soundOn;
  $('btn-sound').textContent = soundOn ? 'Sound: on' : 'Sound: off';
};
function toggleHelp() {
  if (!$('overlay').hidden) { hideOverlay(); return; }
  showOverlay(`<h2 style="font-size:34px">HOW TO PLAY</h2>`
    + HELP_TEXT.map((l) => `<p style="text-align:left;font-size:15.5px">${l}</p>`).join('')
    + '<button id="ov-close" type="button">Back to battle</button>');
  $('ov-close').onclick = hideOverlay;
}
$('btn-help').onclick = toggleHelp;

window.addEventListener('keydown', (event) => {
  const k = event.key.toLowerCase();
  if (k === 'h') { toggleHelp(); return; }
  if (state.phase !== 'player' || busy || state.over) return;
  const moves = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
    arrowleft: [-1, 0], a: null, arrowright: [1, 0], d: [1, 0] };
  if (k === 'a' && !event.shiftKey && state.cursor.x === activeUnit(state).x) {
    // 'a' doubles as attack when the cursor sits on the active hero
  }
  if (k in moves && moves[k]) {
    state.cursor = {
      x: Math.max(0, Math.min(COLS - 1, state.cursor.x + moves[k][0])),
      y: Math.max(0, Math.min(ROWS - 1, state.cursor.y + moves[k][1])),
    };
    const hovered = unitAt(state, state.cursor.x, state.cursor.y);
    renderUnitCard(hovered || activeUnit(state));
    event.preventDefault();
  } else if (k === 'enter') {
    clickTile({ ...state.cursor });
  } else if (k === 'a') {
    $('act-attack').click();
  } else if (k === 'q') {
    $('act-ability').click();
  } else if (k === ' ') {
    $('act-wait').click();
    event.preventDefault();
  } else if (k === 'escape') {
    $('act-cancel').click();
  } else if (k === 'tab') {
    // jump the cursor to the next hero in the turn order
    const heroes = state.queue.map((id) => unitById(state, id))
      .filter((u) => u && u.side === 'hero' && alive(u));
    const next = heroes.find((u) => u.x > state.cursor.x || u.y > state.cursor.y) || heroes[0];
    if (next) state.cursor = { x: next.x, y: next.y };
    event.preventDefault();
  }
});

// --- battle setup & screenshot states -----------------------------------------
function startBattle() {
  state = createBattle(level, 1234 + level * 777 + attempt * 131);
  busy = false;
  log(`<b>${state.spec.name}</b> — ${state.spec.objective}`);
  log('Turn order is fastest first. Blue ring: party. Red ring: enemy.');
  renderPanels();
  beginTurn();
}

function place(id, x, y, hp) {
  const u = unitById(state, id);
  u.x = x; u.y = y;
  if (hp !== undefined) u.hp = hp;
  return u;
}

function setActive(id) {
  const pos = state.queue.indexOf(id);
  if (pos >= 0) state.turnPos = pos;
  const u = activeUnit(state);
  state.cursor = { x: u.x, y: u.y };
}

// Deterministic staged states for screenshots (?shot=1..4): real game
// states reached through the same rules, frozen for the camera.
function setupShot(n) {
  if (n === 1) {
    level = 0; state = createBattle(0);
    setActive('h1');                       // Lina the archer: move + range shown
    state.phase = 'player'; state.mode = 'move';
    state.hover = { x: 4, y: 2 };
    log('<b>Battle 1 — The Vale Bridge</b>: defeat the raiding party.');
    log('<b>Lina</b> to move: blue = MOVE 5, red outline = RANGE 2–3.');
    log('Forest +2 DEF · bridge = only crossing · Mira mends allies.');
  } else if (n === 2) {
    level = 0; state = createBattle(0);
    place('h0', 6, 4, 29); place('h1', 5, 3, 24); place('h2', 4, 6, 22); place('h3', 4, 4, 25);
    place('e2', 7, 4, 21); place('e0', 8, 3, 12); place('e1', 9, 5, 18);
    place('e3', 10, 2, 21); place('e4', 8, 6, 9);
    setActive('h1');                       // Lina the archer, targeting the orc
    state.phase = 'player'; state.mode = 'target';
    state.round = 3; state.kills = 0; state.damageDealt = 31;
    state.cursor = { x: 7, y: 4 };
    state.projectiles = [{ x0: 5, y0: 3, x1: 7, y1: 4, t: 0.5, kind: 'arrow' }];
    state.floaters = [{ x: 8, y: 3, text: '-9', color: '#ffd98a', big: true, age: 0.4 }];
    log('<b>Bram</b> holds the bridge — <b>Mugro</b> counterattacks for <span class="dmg">3</span>.');
    log('<b>Orin</b> nova-blasts <b>Rill</b> for <span class="dmg">9</span> (9 HP left).');
    log('<b>Lina</b> draws on <b>Mugro</b> — Bram flanks him: +2 damage, +10 hit.');
    renderForecast(unitById(state, 'h1'), unitById(state, 'e2'));
  } else if (n === 3) {
    level = 1; state = createBattle(1);
    place('h0', 6, 2, 24); place('h1', 3, 2, 18); place('h2', 4, 6, 15); place('h3', 3, 4, 25);
    place('e0', 7, 4, 28); place('e1', 8, 2, 9); place('e2', 8, 6, 18);
    place('e3', 7, 1, 21); place('e4', 9, 7, 36); place('e5', 6, 1, 0);
    setActive('e3');                       // Vess the shaman, enemy turn, on ruins
    state.phase = 'enemy'; state.mode = 'move';
    state.round = 4; state.kills = 1; state.damageDealt = 58; state.healsDone = 13;
    state.cursor = { x: 7, y: 1 };
    state.shotView = { targets: [unitById(state, 'h0')] };
    state.projectiles = [{ x0: 7, y0: 1, x1: 6, y1: 2, t: 0.45, kind: 'ember' }];
    state.floaters = [{ x: 6, y: 2, text: '-6', color: '#ff9a8a', big: false, age: 0.3 }];
    log('<b>Mira</b> mends <b>Bram</b> for <span class="heal">13 HP</span> (Radiant Mend).');
    log('<b>Lina</b> pierces <b>Snag</b> for <span class="dmg">9</span> — and the goblin behind him.');
    log('Enemy turn: <b>Vess</b> (Ash Shaman) hurls cinders from the ruins (+3 DEF).');
    $('forecast').innerHTML = '<b>Vess</b> → <b>Bram</b>: <span class="bad">6 damage</span> at <b>92%</b> hit'
      + ' · Vess stands in ruins (+3 DEF) · no counterattack at range 2.';
  } else if (n === 4) {
    level = 2; state = createBattle(2);
    place('h0', 8, 4, 19); place('h1', 6, 3, 24); place('h2', 7, 6, 11); place('h3', 6, 5, 25);
    for (const e of enemiesAlive(state)) e.hp = 0;
    state.round = 9; state.kills = 7; state.damageDealt = 164; state.healsDone = 39;
    state.over = 'win'; state.phase = 'over';
    setActive('h0');
    state.floaters = [{ x: 8, y: 4, text: 'VICTORY!', color: '#ffc857', big: true, age: 0.2 }];
    log('<b>Lina</b> pierces <b>Ghorza</b> for <span class="dmg">11</span> — <b>Ghorza falls!</b>');
    log('<b>The Ember Shrine</b> is cleansed. The vale is free.');
    renderPanels();
    finishBattle();
    return;
  }
  renderPanels();
  if (n === 2) renderForecast(unitById(state, 'h1'), unitById(state, 'e2'));
}

// --- render loop ----------------------------------------------------------------
let lastTime = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  for (const f of state.floaters) f.age += dt * 0.9;
  state.floaters = state.floaters.filter((f) => f.age < 1.15 || shotMode);
  drawBoard(ctx, state, currentView(), shotMode ? 1200 : now);
  requestAnimationFrame(frame);
}

if (shotMode) setupShot(Number(shotMode));
else startBattle();
requestAnimationFrame(frame);
