// Embergrid rendering: the whole board is drawn with canvas paths —
// meadow, forest, river, ruins and shrine tiles, plus a distinct
// silhouette per unit class so the grid reads at a glance.

import { COLS, ROWS, TILE } from './config.js';
import { key, alive, activeUnit, unitAt } from './rules.js';

const hash = (x, y, n) => {
  let h = (x * 374761393 + y * 668265263 + n * 2246822519) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  return ((h * 1274126177) >>> 0) / 4294967296;
};

function tileBase(ctx, code, x, y, t) {
  const px = x * TILE, py = y * TILE;
  const v = hash(x, y, 1);
  const palettes = {
    '.': ['#7fae4e', '#74a347', '#88b556'], 'T': ['#5d8f43', '#54843c', '#679a4b'],
    '^': ['#a8a05e', '#9c9455', '#b3aa68'], 'R': ['#9a8f7a', '#8f8470', '#a59a85'],
    '~': ['#2e7fb8', '#2a76ad', '#3588c2'], '=': ['#8a6b42', '#80633c', '#94744a'],
    '*': ['#7a5a4a', '#715243', '#846352'],
  };
  ctx.fillStyle = palettes[code][Math.floor(v * 3)];
  ctx.fillRect(px, py, TILE, TILE);
  // soft checker + bevel so individual tiles stay readable
  if ((x + y) % 2 === 0) { ctx.fillStyle = 'rgba(255,255,240,0.06)'; ctx.fillRect(px, py, TILE, TILE); }
  ctx.strokeStyle = 'rgba(40,30,15,0.28)';
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ctx.fillRect(px, py, TILE, 3);

  if (code === '.' || code === 'T') {           // grass tufts
    ctx.strokeStyle = 'rgba(46,90,32,0.55)'; ctx.lineWidth = 1.6;
    for (let i = 0; i < 5; i++) {
      const gx = px + 8 + hash(x, y, 10 + i) * 48, gy = py + 14 + hash(x, y, 20 + i) * 42;
      ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx - 3, gy - 7);
      ctx.moveTo(gx + 3, gy); ctx.lineTo(gx + 5, gy - 8); ctx.stroke();
    }
  }
  if (code === 'T') drawTrees(ctx, px, py, x, y);
  if (code === '^') drawHill(ctx, px, py);
  if (code === 'R') drawRuins(ctx, px, py, x, y);
  if (code === '~') drawRiver(ctx, px, py, x, y, t);
  if (code === '=') drawBridge(ctx, px, py);
  if (code === '*') drawShrine(ctx, px, py, t);
}

function drawTrees(ctx, px, py, x, y) {
  const spots = [[20, 42], [44, 34], [32, 50]];
  for (let i = 0; i < spots.length; i++) {
    const [ox, oy] = spots[i];
    const s = 0.85 + hash(x, y, 30 + i) * 0.4;
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath(); ctx.ellipse(px + ox, py + oy + 8 * s, 13 * s, 4.5 * s, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#5a3d22';
    ctx.fillRect(px + ox - 2.5 * s, py + oy - 4 * s, 5 * s, 12 * s);
    const greens = ['#1f5c2e', '#2e7a3a', '#3f9a4a'];
    for (let layer = 0; layer < 3; layer++) {
      ctx.fillStyle = greens[layer];
      const w = (17 - layer * 4) * s, top = py + oy - (30 - layer * 8) * s;
      ctx.beginPath();
      ctx.moveTo(px + ox - w, top + 16 * s);
      ctx.lineTo(px + ox, top);
      ctx.lineTo(px + ox + w, top + 16 * s);
      ctx.closePath(); ctx.fill();
    }
  }
}

function drawHill(ctx, px, py) {
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath(); ctx.ellipse(px + 32, py + 52, 27, 7, 0, 0, 7); ctx.fill();
  const grad = ctx.createLinearGradient(px, py + 8, px, py + 56);
  grad.addColorStop(0, '#b7a468'); grad.addColorStop(1, '#7d6c3e');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(px + 4, py + 54); ctx.quadraticCurveTo(px + 32, py + 2, px + 60, py + 54);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(90,70,35,0.6)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(px + 16, py + 42); ctx.quadraticCurveTo(px + 32, py + 30, px + 48, py + 42); ctx.stroke();
  ctx.fillStyle = '#e8dcb0';
  ctx.beginPath(); ctx.ellipse(px + 32, py + 18, 9, 4, 0, 0, 7); ctx.fill();
}

function drawRuins(ctx, px, py, x, y) {
  ctx.fillStyle = 'rgba(0,0,0,0.16)'; ctx.fillRect(px + 4, py + 48, 56, 10);
  const stone = ['#b8ae99', '#a2987f', '#c4bba6'];
  const pillar = (ox, h, i) => {
    ctx.fillStyle = stone[i % 3];
    ctx.fillRect(px + ox, py + 56 - h, 11, h);
    ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(px + ox + 7, py + 56 - h, 4, h);
    ctx.fillStyle = stone[(i + 1) % 3]; ctx.fillRect(px + ox - 2, py + 52 - h, 15, 5);
    ctx.strokeStyle = 'rgba(70,60,45,0.5)'; ctx.lineWidth = 1;
    for (let s = 8; s < h; s += 9) { ctx.beginPath(); ctx.moveTo(px + ox, py + 56 - s); ctx.lineTo(px + ox + 11, py + 56 - s); ctx.stroke(); }
  };
  pillar(9, 34 + hash(x, y, 41) * 12, 0);
  pillar(43, 24 + hash(x, y, 42) * 14, 1);
  ctx.fillStyle = stone[2];
  ctx.save(); ctx.translate(px + 30, py + 52); ctx.rotate(0.35); ctx.fillRect(-13, -4, 26, 8); ctx.restore();
}

function drawRiver(ctx, px, py, x, y, t) {
  ctx.strokeStyle = 'rgba(190,230,255,0.65)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const yy = py + 14 + i * 18 + Math.sin(t / 700 + x + i) * 1.6;
    const off = hash(x, y, 50 + i) * 16;
    ctx.beginPath();
    ctx.moveTo(px + 5 + off, yy);
    ctx.quadraticCurveTo(px + 20 + off, yy - 5, px + 34 + off, yy);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fillRect(px, py, 4, TILE);
}

function drawBridge(ctx, px, py) {
  ctx.fillStyle = '#6e5233'; ctx.fillRect(px, py + 6, TILE, TILE - 12);
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i % 2 ? '#96754c' : '#a37f52';
    ctx.fillRect(px + 3 + i * 12, py + 8, 10, TILE - 16);
    ctx.strokeStyle = 'rgba(60,40,20,0.55)'; ctx.lineWidth = 1;
    ctx.strokeRect(px + 3 + i * 12, py + 8, 10, TILE - 16);
  }
  ctx.fillStyle = '#5a4025';
  ctx.fillRect(px, py + 2, TILE, 6); ctx.fillRect(px, py + TILE - 8, TILE, 6);
}

function drawShrine(ctx, px, py, t) {
  const pulse = 0.75 + Math.sin(t / 420) * 0.25;
  const glow = ctx.createRadialGradient(px + 32, py + 34, 4, px + 32, py + 34, 34);
  glow.addColorStop(0, `rgba(255,150,50,${0.55 * pulse})`);
  glow.addColorStop(1, 'rgba(255,120,40,0)');
  ctx.fillStyle = glow; ctx.fillRect(px, py, TILE, TILE);
  ctx.strokeStyle = '#c98a4a'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(px + 32, py + 36, 19, 0, 7); ctx.stroke();
  ctx.beginPath(); ctx.arc(px + 32, py + 36, 12, 0, 7); ctx.stroke();
  for (const [ox, h] of [[22, 26], [32, 36], [42, 22]]) {
    const g = ctx.createLinearGradient(px, py + 52 - h, px, py + 52);
    g.addColorStop(0, '#ffd98a'); g.addColorStop(0.5, '#ff7a2f'); g.addColorStop(1, '#b33c10');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(px + ox - 6, py + 52); ctx.lineTo(px + ox, py + 52 - h); ctx.lineTo(px + ox + 6, py + 52);
    ctx.closePath(); ctx.fill();
  }
}

// --- unit silhouettes ------------------------------------------------------
// Each class gets its own outline: plume, hood, pointed hat, halo, ears,
// bulk, mask or horns, so a player never confuses friend with foe.

function bodyBase(ctx, cx, cy, robe, trim) {
  ctx.fillStyle = robe;
  ctx.beginPath();
  ctx.moveTo(cx - 13, cy + 20); ctx.quadraticCurveTo(cx - 11, cy - 6, cx, cy - 8);
  ctx.quadraticCurveTo(cx + 11, cy - 6, cx + 13, cy + 20);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = trim; ctx.fillRect(cx - 13, cy + 15, 26, 5);
}

function head(ctx, cx, cy, skin) {
  ctx.fillStyle = skin;
  ctx.beginPath(); ctx.arc(cx, cy - 14, 9, 0, 7); ctx.fill();
  ctx.fillStyle = '#241a12';
  ctx.beginPath(); ctx.arc(cx - 3.2, cy - 14, 1.5, 0, 7); ctx.arc(cx + 3.2, cy - 14, 1.5, 0, 7); ctx.fill();
}

const PAINTERS = {
  knight(ctx, cx, cy) {
    bodyBase(ctx, cx, cy, '#7d8aa0', '#c8402e');
    ctx.fillStyle = '#aeb9cc';                       // shield
    ctx.beginPath();
    ctx.moveTo(cx - 20, cy - 4); ctx.lineTo(cx - 7, cy - 4); ctx.lineTo(cx - 7, cy + 10);
    ctx.quadraticCurveTo(cx - 13, cy + 18, cx - 20, cy + 10); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c8402e'; ctx.fillRect(cx - 15.5, cy - 4, 4, 16);
    ctx.strokeStyle = '#e8eef7'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';   // sword
    ctx.beginPath(); ctx.moveTo(cx + 11, cy + 8); ctx.lineTo(cx + 22, cy - 12); ctx.stroke();
    ctx.strokeStyle = '#8a6b2f'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(cx + 8, cy + 2); ctx.lineTo(cx + 15, cy + 6); ctx.stroke();
    head(ctx, cx, cy, '#e8b98d');
    ctx.fillStyle = '#c3cedd';                       // helm + plume
    ctx.beginPath(); ctx.arc(cx, cy - 16, 10, Math.PI, 0); ctx.fill();
    ctx.fillRect(cx - 10, cy - 17, 20, 4);
    ctx.fillStyle = '#e0442e';
    ctx.beginPath(); ctx.moveTo(cx - 2, cy - 26); ctx.quadraticCurveTo(cx + 12, cy - 30, cx + 13, cy - 18);
    ctx.quadraticCurveTo(cx + 5, cy - 22, cx - 2, cy - 20); ctx.closePath(); ctx.fill();
  },
  archer(ctx, cx, cy) {
    bodyBase(ctx, cx, cy, '#3e7a3a', '#8a6b2f');
    ctx.strokeStyle = '#7a4a22'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';   // bow
    ctx.beginPath(); ctx.arc(cx + 14, cy - 2, 17, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = '#f3e5c3'; ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(cx + 14 + 17 * Math.cos(-1.25), cy - 2 + 17 * Math.sin(-1.25));
    ctx.lineTo(cx + 14 + 17 * Math.cos(1.25), cy - 2 + 17 * Math.sin(1.25)); ctx.stroke();
    ctx.fillStyle = '#6e5233'; ctx.fillRect(cx - 17, cy - 8, 6, 15);          // quiver
    ctx.strokeStyle = '#e8dcb0'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(cx - 15, cy - 8); ctx.lineTo(cx - 17, cy - 17);
    ctx.moveTo(cx - 12, cy - 8); ctx.lineTo(cx - 12, cy - 18); ctx.stroke();
    head(ctx, cx, cy, '#d99e6b');
    ctx.fillStyle = '#2e5c2c';                       // hood
    ctx.beginPath(); ctx.arc(cx, cy - 15, 11, Math.PI * 0.95, Math.PI * 2.05);
    ctx.quadraticCurveTo(cx, cy - 6, cx - 11, cy - 13); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(cx + 4, cy - 25); ctx.lineTo(cx + 13, cy - 16); ctx.lineTo(cx + 3, cy - 15);
    ctx.closePath(); ctx.fill();
  },
  mage(ctx, cx, cy) {
    bodyBase(ctx, cx, cy, '#5a2a7a', '#ffc857');
    ctx.strokeStyle = '#6e4520'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';   // staff
    ctx.beginPath(); ctx.moveTo(cx + 15, cy + 18); ctx.lineTo(cx + 18, cy - 20); ctx.stroke();
    const g = ctx.createRadialGradient(cx + 18, cy - 24, 1, cx + 18, cy - 24, 10);
    g.addColorStop(0, '#ffe9b8'); g.addColorStop(0.55, '#ff7a2f'); g.addColorStop(1, 'rgba(255,90,30,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx + 18, cy - 24, 10, 0, 7); ctx.fill();
    head(ctx, cx, cy, '#e8b98d');
    ctx.fillStyle = '#e8e2d4';                       // beard
    ctx.beginPath(); ctx.moveTo(cx - 7, cy - 10); ctx.lineTo(cx, cy + 4); ctx.lineTo(cx + 7, cy - 10);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#4a2170';                       // pointed hat
    ctx.beginPath(); ctx.moveTo(cx - 13, cy - 19); ctx.lineTo(cx + 3, cy - 42); ctx.lineTo(cx + 12, cy - 19);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffc857'; ctx.fillRect(cx - 13, cy - 21, 25, 4);
  },
  healer(ctx, cx, cy) {
    bodyBase(ctx, cx, cy, '#f0e6d2', '#c99a2e');
    ctx.strokeStyle = '#a37f2e'; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx + 15, cy + 18); ctx.lineTo(cx + 16, cy - 16); ctx.stroke();
    ctx.fillStyle = '#ffd98a';                       // cross on staff
    ctx.fillRect(cx + 13, cy - 26, 6, 16); ctx.fillRect(cx + 9, cy - 22, 14, 5);
    head(ctx, cx, cy, '#f0c49b');
    ctx.fillStyle = '#7a4a22';                       // hair
    ctx.beginPath(); ctx.arc(cx, cy - 16, 10, Math.PI, 0); ctx.fill();
    ctx.fillRect(cx - 11, cy - 16, 4, 16); ctx.fillRect(cx + 7, cy - 16, 4, 16);
    ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 2.6;                          // halo
    ctx.beginPath(); ctx.ellipse(cx, cy - 30, 9, 3.4, 0, 0, 7); ctx.stroke();
  },
  goblin(ctx, cx, cy) {
    ctx.fillStyle = '#8a4a2a';
    ctx.beginPath();
    ctx.moveTo(cx - 12, cy + 19); ctx.quadraticCurveTo(cx - 11, cy - 4, cx, cy - 5);
    ctx.quadraticCurveTo(cx + 11, cy - 4, cx + 12, cy + 19); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c8402e'; ctx.fillRect(cx - 12, cy + 11, 24, 5);
    ctx.strokeStyle = '#6fae3f'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx - 9, cy + 2); ctx.lineTo(cx - 17, cy + 11); ctx.stroke();
    ctx.strokeStyle = '#d8dee8'; ctx.lineWidth = 3; ctx.lineCap = 'round';     // dagger
    ctx.beginPath(); ctx.moveTo(cx + 9, cy + 8); ctx.lineTo(cx + 19, cy - 4); ctx.stroke();
    ctx.fillStyle = '#6fae3f';                       // long ears
    ctx.beginPath(); ctx.moveTo(cx - 7, cy - 16); ctx.lineTo(cx - 21, cy - 22); ctx.lineTo(cx - 8, cy - 8);
    ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(cx + 7, cy - 16); ctx.lineTo(cx + 21, cy - 22); ctx.lineTo(cx + 8, cy - 8);
    ctx.closePath(); ctx.fill();
    head(ctx, cx, cy, '#7fbf47');
    ctx.fillStyle = '#241a12';
    ctx.beginPath(); ctx.moveTo(cx - 4, cy - 7); ctx.lineTo(cx + 4, cy - 7); ctx.lineTo(cx, cy - 3);
    ctx.closePath(); ctx.fill();
  },
  orc(ctx, cx, cy) {
    bodyBase(ctx, cx, cy, '#7a2e22', '#2c1c10');
    ctx.fillStyle = '#9aa3b2';                       // breastplate
    ctx.beginPath();
    ctx.moveTo(cx - 9, cy - 6); ctx.lineTo(cx + 9, cy - 6);
    ctx.lineTo(cx + 7, cy + 12); ctx.lineTo(cx - 7, cy + 12);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(40,30,20,0.55)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(cx, cy - 6); ctx.lineTo(cx, cy + 12); ctx.stroke();
    ctx.fillStyle = '#8a8f99';                       // pauldrons
    ctx.beginPath(); ctx.arc(cx - 14, cy - 4, 8, 0, 7); ctx.arc(cx + 14, cy - 4, 8, 0, 7); ctx.fill();
    ctx.strokeStyle = '#6e4520'; ctx.lineWidth = 4; ctx.lineCap = 'round';     // axe haft
    ctx.beginPath(); ctx.moveTo(cx + 13, cy + 16); ctx.lineTo(cx + 21, cy - 14); ctx.stroke();
    ctx.fillStyle = '#c3cedd';                       // axe head
    ctx.beginPath(); ctx.moveTo(cx + 21, cy - 16); ctx.quadraticCurveTo(cx + 33, cy - 12, cx + 29, cy + 1);
    ctx.quadraticCurveTo(cx + 23, cy - 4, cx + 19, cy - 3); ctx.closePath(); ctx.fill();
    head(ctx, cx, cy, '#5d8f43');
    ctx.fillStyle = '#f3e5c3';                       // tusks
    ctx.beginPath(); ctx.moveTo(cx - 6, cy - 6); ctx.lineTo(cx - 4, cy - 12); ctx.lineTo(cx - 2, cy - 6);
    ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(cx + 2, cy - 6); ctx.lineTo(cx + 4, cy - 12); ctx.lineTo(cx + 6, cy - 6);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#2c1c10'; ctx.fillRect(cx - 10, cy - 25, 20, 6);         // war band
  },
  shaman(ctx, cx, cy) {
    bodyBase(ctx, cx, cy, '#274b4f', '#b33c10');
    ctx.strokeStyle = '#4a3220'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx + 15, cy + 18); ctx.lineTo(cx + 17, cy - 18); ctx.stroke();
    ctx.fillStyle = '#e8e2d4';                       // skull
    ctx.beginPath(); ctx.arc(cx + 17, cy - 23, 7, 0, 7); ctx.fill();
    ctx.fillRect(cx + 13, cy - 19, 8, 5);
    ctx.fillStyle = '#241a12';
    ctx.beginPath(); ctx.arc(cx + 14.5, cy - 24, 2, 0, 7); ctx.arc(cx + 19.5, cy - 24, 2, 0, 7); ctx.fill();
    head(ctx, cx, cy, '#a8c8b8');
    ctx.fillStyle = '#e8e2d4';                       // bone mask
    ctx.beginPath(); ctx.ellipse(cx, cy - 14, 9.5, 10.5, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#b33c10';
    ctx.beginPath(); ctx.arc(cx - 3.4, cy - 15, 2.1, 0, 7); ctx.arc(cx + 3.4, cy - 15, 2.1, 0, 7); ctx.fill();
    ctx.strokeStyle = '#7a6a55'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(cx - 4, cy - 7); ctx.lineTo(cx + 4, cy - 7); ctx.stroke();
    ctx.strokeStyle = '#c8402e'; ctx.lineWidth = 2.4;                          // feather
    ctx.beginPath(); ctx.moveTo(cx - 6, cy - 23); ctx.quadraticCurveTo(cx - 14, cy - 32, cx - 11, cy - 38); ctx.stroke();
  },
  chief(ctx, cx, cy) {
    ctx.save(); ctx.translate(cx, cy); ctx.scale(1.22, 1.22); ctx.translate(-cx, -cy);
    PAINTERS.orc(ctx, cx, cy);
    ctx.restore();
    ctx.strokeStyle = '#e8dcb0'; ctx.lineWidth = 4; ctx.lineCap = 'round';     // horns
    ctx.beginPath(); ctx.moveTo(cx - 10, cy - 30); ctx.quadraticCurveTo(cx - 22, cy - 34, cx - 20, cy - 44); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 10, cy - 30); ctx.quadraticCurveTo(cx + 22, cy - 34, cx + 20, cy - 44); ctx.stroke();
    ctx.fillStyle = '#ffc857';                       // crown
    ctx.beginPath();
    ctx.moveTo(cx - 10, cy - 28); ctx.lineTo(cx - 10, cy - 37); ctx.lineTo(cx - 4, cy - 31);
    ctx.lineTo(cx, cy - 39); ctx.lineTo(cx + 4, cy - 31); ctx.lineTo(cx + 10, cy - 37);
    ctx.lineTo(cx + 10, cy - 28); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ff4d4d';
    ctx.beginPath(); ctx.arc(cx, cy - 31, 2.6, 0, 7); ctx.fill();
  },
};

function drawUnit(ctx, unit, t, isActive) {
  const cx = unit.x * TILE + TILE / 2;
  const bob = isActive ? Math.sin(t / 260) * 2 : 0;
  const cy = unit.y * TILE + TILE / 2 + 2 + bob;
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath(); ctx.ellipse(cx, unit.y * TILE + 54, 19, 6, 0, 0, 7); ctx.fill();
  // side ring: blue heroes, red enemies, gold pulse on the active unit
  ctx.lineWidth = isActive ? 4 : 3;
  ctx.strokeStyle = isActive ? '#ffc857' : unit.side === 'hero' ? '#3fa7ff' : '#ff4d4d';
  ctx.beginPath(); ctx.ellipse(cx, unit.y * TILE + 54, isActive ? 24 + Math.sin(t / 260) * 2 : 21, 8, 0, 0, 7); ctx.stroke();
  PAINTERS[unit.cls](ctx, cx, cy);
  if (unit.stunned) {
    ctx.font = 'bold 15px Georgia'; ctx.textAlign = 'center'; ctx.fillStyle = '#ffe9b8';
    ctx.fillText('✦ ✦', cx, unit.y * TILE + 12);
  }
  // HP bar with numbers, readable when the screenshot shrinks
  const w = 46, px = cx - w / 2, py = unit.y * TILE + 2;
  ctx.fillStyle = 'rgba(15,10,5,0.82)';
  ctx.beginPath(); ctx.roundRect(px - 1, py - 1, w + 2, 11, 4); ctx.fill();
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = frac > 0.45 ? '#58c24a' : frac > 0.22 ? '#ffb02e' : '#ff4d4d';
  if (frac > 0) { ctx.beginPath(); ctx.roundRect(px, py, w * frac, 9, 3); ctx.fill(); }
  ctx.font = 'bold 10px Georgia'; ctx.textAlign = 'center';
  ctx.fillStyle = '#fff8e6';
  ctx.fillText(`${unit.hp}/${unit.maxHp}`, cx, py + 8.5);
}

// Full board: terrain, highlights, path preview, units, effects, floaters.
export function drawBoard(ctx, state, view, t) {
  ctx.clearRect(0, 0, COLS * TILE, ROWS * TILE);
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    tileBase(ctx, state.spec.map[y][x], x, y, t);
  }

  const active = activeUnit(state);
  if (view.reachable && state.phase === 'player') {
    for (const node of view.reachable.values()) {
      if (node.x === active.x && node.y === active.y) continue;
      ctx.fillStyle = 'rgba(63,167,255,0.38)';
      ctx.fillRect(node.x * TILE + 2, node.y * TILE + 2, TILE - 4, TILE - 4);
      ctx.fillStyle = 'rgba(220,240,255,0.9)';
      ctx.beginPath(); ctx.arc(node.x * TILE + 32, node.y * TILE + 32, 4, 0, 7); ctx.fill();
    }
  }
  if (view.attackTiles) {
    // In move mode the attack range is a faint red outline so both ranges
    // read at once; when targeting it fills in solid.
    const targeting = state.mode === 'target' || state.mode === 'ability';
    for (const tile of view.attackTiles) {
      if (targeting) {
        ctx.fillStyle = 'rgba(255,77,77,0.30)';
        ctx.fillRect(tile.x * TILE + 2, tile.y * TILE + 2, TILE - 4, TILE - 4);
      }
      ctx.strokeStyle = targeting ? 'rgba(255,120,90,0.9)' : 'rgba(255,77,77,0.55)';
      ctx.lineWidth = targeting ? 2 : 2.5;
      ctx.strokeRect(tile.x * TILE + 3, tile.y * TILE + 3, TILE - 6, TILE - 6);
    }
  }
  if (view.path && view.path.length > 1) {
    ctx.strokeStyle = '#ffe9b8'; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.setLineDash([2, 9]);
    ctx.beginPath();
    view.path.forEach((p, i) => {
      const px = p.x * TILE + 32, py = p.y * TILE + 40;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke(); ctx.setLineDash([]);
  }
  // target reticles on legal targets
  if (view.targets) {
    for (const u of view.targets) {
      const cx = u.x * TILE + 32, cy = u.y * TILE + 32;
      // green only for allies the party is about to mend; foes are red
      ctx.strokeStyle = u.side === 'hero' && state.phase === 'player' ? '#9fe870' : '#ff4d4d';
      ctx.lineWidth = 3;
      const r = 27 + Math.sin(t / 220) * 2.5;
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        ctx.beginPath();
        ctx.moveTo(cx + sx * r, cy + sy * (r - 11));
        ctx.lineTo(cx + sx * r, cy + sy * r);
        ctx.lineTo(cx + sx * (r - 11), cy + sy * r);
        ctx.stroke();
      }
    }
  }
  // keyboard cursor
  ctx.strokeStyle = 'rgba(255,248,230,0.95)'; ctx.lineWidth = 2.5;
  ctx.strokeRect(state.cursor.x * TILE + 1.5, state.cursor.y * TILE + 1.5, TILE - 3, TILE - 3);

  const sorted = state.units.filter(alive).slice().sort((a, b) => a.y - b.y);
  for (const u of sorted) drawUnit(ctx, u, t, active && u.id === active.id && !state.over);

  for (const p of state.projectiles) drawProjectile(ctx, p);
  for (const f of state.floaters) {
    ctx.font = `bold ${f.big ? 30 : 22}px Georgia`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(20,12,6,0.85)';
    const yy = f.y * TILE + 18 - f.age * 34;
    ctx.strokeText(f.text, f.x * TILE + 32, yy);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x * TILE + 32, yy);
  }
  // drifting embers over the vale
  ctx.fillStyle = 'rgba(255,170,80,0.55)';
  for (let i = 0; i < 26; i++) {
    const ex = (hash(i, 7, 3) * COLS * TILE + t * 0.012 * (1 + hash(i, 8, 3))) % (COLS * TILE);
    const ey = (hash(i, 9, 3) * ROWS * TILE - t * 0.02 * (0.5 + hash(i, 10, 3))) % (ROWS * TILE);
    ctx.beginPath(); ctx.arc(ex, ey < 0 ? ey + ROWS * TILE : ey, 1.6, 0, 7); ctx.fill();
  }
}

function drawProjectile(ctx, p) {
  const x = (p.x0 + (p.x1 - p.x0) * p.t) * TILE + 32;
  const y = (p.y0 + (p.y1 - p.y0) * p.t) * TILE + 26 - Math.sin(p.t * Math.PI) * 26;
  if (p.kind === 'arrow') {
    const ang = Math.atan2(p.y1 - p.y0, p.x1 - p.x0);
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    ctx.strokeStyle = '#8a6b42'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-13, 0); ctx.lineTo(11, 0); ctx.stroke();
    ctx.fillStyle = '#e8eef7';
    ctx.beginPath(); ctx.moveTo(11, -4); ctx.lineTo(18, 0); ctx.lineTo(11, 4); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e0442e'; ctx.fillRect(-15, -4, 6, 8);
    ctx.restore();
  } else {
    const g = ctx.createRadialGradient(x, y, 1, x, y, p.kind === 'heal' ? 15 : 18);
    g.addColorStop(0, '#fff8e6');
    g.addColorStop(0.5, p.kind === 'heal' ? '#9fe870' : '#ff7a2f');
    g.addColorStop(1, 'rgba(255,90,30,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, p.kind === 'heal' ? 15 : 18, 0, 7); ctx.fill();
  }
}

export { unitAt, key };
