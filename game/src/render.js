// All drawing for Lika Liku Tembok: a sunlit archipelago island per level — turquoise sea,
// a sandy shore with palms, sandy paths between lush hedge walls dotted with flowers, gold
// coins and gems in the dead ends, and the golden split gate (candi bentar) marking the way
// out with a pillar of light. Fog of war is a soft indigo mist: lit around the explorer,
// dim memory where you have been, dark where the map has not filled in yet. The corner
// minimap fills tile by tile as you explore. HUD, title, pause and win screens live here
// too, and buttonsFor() is the one layout both drawing and click hit-testing share.

import { COLORS, FLOWER_COLORS, GEM_COLORS, LEVELS, TILE } from './config.js';
import { cellCentre } from './maze.js';
import { tileHash } from './random.js';
import { SCREEN_PAUSE, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN, formatTime } from './world.js';

const FONT = '"Trebuchet MS", "Segoe UI", Verdana, sans-serif';

function uiScale(w, h) {
  return Math.max(0.62, Math.min(1.35, Math.min(w / 1280, h / 800)));
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, align = 'center', weight = 800) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function star(ctx, cx, cy, r, fill) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 === 0 ? r : r * 0.46;
    const x = cx + Math.cos(angle) * rad;
    const y = cy + Math.sin(angle) * rad;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

/** Clickable layout per screen — render draws these, main.js hit-tests the same rects. */
export function buttonsFor(world, w, h) {
  const s = uiScale(w, h);
  const buttons = [];
  if (world.screen === SCREEN_TITLE) {
    const cardW = 196 * s;
    const cardH = 118 * s;
    const gap = 14 * s;
    const totalW = LEVELS.length * cardW + (LEVELS.length - 1) * gap;
    const startX = (w - totalW) / 2;
    const cardY = h - 196 * s;
    LEVELS.forEach((level, i) => {
      buttons.push({
        id: `level-${i}`,
        kind: 'card',
        level: i,
        x: startX + i * (cardW + gap),
        y: cardY,
        w: cardW,
        h: cardH,
      });
    });
    buttons.push({
      id: 'start',
      kind: 'primary',
      label: '▶  MULAI BERMAIN',
      x: w / 2 - 170 * s,
      y: cardY - 86 * s,
      w: 340 * s,
      h: 62 * s,
    });
  } else if (world.screen === SCREEN_PLAY) {
    const bw = 74 * s;
    const bh = 34 * s;
    const y = h - bh - 14 * s;
    buttons.push({ id: 'pause', kind: 'small', label: 'Jeda', x: w - (bw + 10 * s) * 3 - 6 * s, y, w: bw, h: bh });
    buttons.push({ id: 'restart', kind: 'small', label: 'Ulang', x: w - (bw + 10 * s) * 2 - 6 * s, y, w: bw, h: bh });
    buttons.push({ id: 'menu', kind: 'small', label: 'Menu', x: w - (bw + 10 * s) - 6 * s, y, w: bw, h: bh });
  } else if (world.screen === SCREEN_PAUSE) {
    const bw = 260 * s;
    const bh = 54 * s;
    const x = w / 2 - bw / 2;
    buttons.push({ id: 'resume', kind: 'primary', label: 'Lanjut Bermain', x, y: h / 2 - 30 * s, w: bw, h: bh });
    buttons.push({ id: 'restart', kind: 'button', label: 'Ulang Level', x, y: h / 2 + 38 * s, w: bw, h: bh });
    buttons.push({ id: 'menu', kind: 'button', label: 'Menu Utama', x, y: h / 2 + 106 * s, w: bw, h: bh });
  } else if (world.screen === SCREEN_WIN) {
    const bw = 250 * s;
    const bh = 54 * s;
    const x = w / 2 - bw / 2;
    const last = world.levelIndex >= LEVELS.length - 1;
    buttons.push({
      id: last ? 'menu' : 'next',
      kind: 'primary',
      label: last ? 'Menu Utama' : 'Level Berikutnya  ▶',
      x,
      y: h / 2 + 152 * s,
      w: bw,
      h: bh,
    });
    buttons.push({ id: 'restart', kind: 'button', label: 'Ulang Level', x: x - bw - 16 * s, y: h / 2 + 152 * s, w: bw, h: bh });
    buttons.push({ id: 'menu', kind: 'button', label: 'Menu Utama', x: x + bw + 16 * s, y: h / 2 + 152 * s, w: bw, h: bh });
  }
  return buttons;
}

export function draw(ctx, world, view) {
  const { w, h } = view;
  const s = uiScale(w, h);
  drawOcean(ctx, world, w, h);

  if (world.screen === SCREEN_TITLE) {
    const { tileCols, tileRows } = world.maze;
    const tilePx = Math.min(w / (tileCols + 7), h / (tileRows + 7));
    drawWorld(ctx, world, w, h, tileCols / 2, tileRows / 2, tilePx, false);
    drawTitle(ctx, world, view, s);
    return;
  }

  const zoom = Math.max(0.85, Math.min(1.5, h / 600));
  const tilePx = TILE * zoom;
  const cam = clampCamera(world, w, h, tilePx);
  cam.x += (view.shakeX || 0) / tilePx;
  cam.y += (view.shakeY || 0) / tilePx;
  drawWorld(ctx, world, w, h, cam.x, cam.y, tilePx, world.fogEnabled);
  drawPlayerLight(ctx, world, w, h, cam, tilePx);
  drawHud(ctx, world, view, s, cam, tilePx);

  if (world.screen === SCREEN_PAUSE) drawPause(ctx, world, view, s);
  if (world.screen === SCREEN_WIN) drawWin(ctx, world, view, s);
}

function drawPlayerLight(ctx, world, w, h, cam, tilePx) {
  const px = (world.player.x - cam.x) * tilePx + w / 2;
  const py = (world.player.y - cam.y) * tilePx + h / 2;
  const light = ctx.createRadialGradient(px, py, 0, px, py, tilePx * 8.5);
  light.addColorStop(0, 'rgba(255,214,120,0.17)');
  light.addColorStop(0.55, 'rgba(255,214,120,0.05)');
  light.addColorStop(1, 'rgba(255,214,120,0)');
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, w, h);
  const vignette = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.max(w, h) * 0.78);
  vignette.addColorStop(0, 'rgba(6,16,32,0)');
  vignette.addColorStop(1, 'rgba(6,16,32,0.34)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, w, h);
}

function clampCamera(world, w, h, tilePx) {
  const { tileCols, tileRows } = world.maze;
  const viewTilesX = w / tilePx;
  const viewTilesY = h / tilePx;
  const margin = 5;
  const clampAxis = (value, size, viewTiles) => {
    if (size + margin * 2 <= viewTiles) return size / 2;
    const lo = viewTiles / 2 - margin;
    const hi = size - viewTiles / 2 + margin;
    return Math.max(lo, Math.min(hi, value));
  };
  return {
    x: clampAxis(world.camera.x, tileCols, viewTilesX),
    y: clampAxis(world.camera.y, tileRows, viewTilesY),
  };
}

function drawOcean(ctx, world, w, h) {
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#0e9bbd');
  grad.addColorStop(0.55, COLORS.oceanMid);
  grad.addColorStop(1, COLORS.oceanDeep);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  // Sun sparkles drifting on the water.
  const cell = 74;
  for (let gy = 0; gy < h / cell + 1; gy++) {
    for (let gx = 0; gx < w / cell + 1; gx++) {
      const hash = tileHash(gx, gy, 41);
      if (hash < 0.45) continue;
      const x = gx * cell + hash * 50 + Math.sin(world.time * 0.7 + hash * 20) * 7;
      const y = gy * cell + tileHash(gx, gy, 42) * 50;
      const twinkle = 0.25 + 0.55 * Math.abs(Math.sin(world.time * 1.6 + hash * 30));
      ctx.strokeStyle = `rgba(189,243,255,${twinkle * 0.5})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - 9, y);
      ctx.quadraticCurveTo(x, y - 3.5, x + 9, y);
      ctx.stroke();
    }
  }
}

function drawWorld(ctx, world, w, h, camX, camY, tilePx, fogOn) {
  const maze = world.maze;
  const toX = (tx) => (tx - camX) * tilePx + w / 2;
  const toY = (ty) => (ty - camY) * tilePx + h / 2;
  const minTx = Math.max(0, Math.floor(camX - w / tilePx / 2) - 2);
  const maxTx = Math.min(maze.tileCols - 1, Math.ceil(camX + w / tilePx / 2) + 2);
  const minTy = Math.max(0, Math.floor(camY - h / tilePx / 2) - 2);
  const maxTy = Math.min(maze.tileRows - 1, Math.ceil(camY + h / tilePx / 2) + 2);

  // Island, paths and hedges are static per island: pre-rendered once to an offscreen
  // canvas (keyed by maze + tile size), then blitted — the frame budget goes to fog,
  // light and particles instead of thousands of hedge blobs.
  const layer = staticLayer(world, tilePx);
  ctx.drawImage(layer, toX(-2), toY(-2));

  // Start marker: a little red-white flag where the run begins (kept dynamic, it waves).
  drawStartFlag(ctx, world, toX, toY, tilePx);

  drawTreasure(ctx, world, toX, toY, tilePx, fogOn);

  if (world.screen !== SCREEN_TITLE) drawPlayer(ctx, world, toX, toY, tilePx);

  if (fogOn) drawFog(ctx, world, toX, toY, tilePx, minTx, maxTx, minTy, maxTy);

  // The gate and its beacon pierce the mist: the way out is always marked.
  drawGate(ctx, world, toX, toY, tilePx);
  drawParticles(ctx, world, toX, toY, tilePx);
  drawFloaters(ctx, world, toX, toY, tilePx);
}

let staticCache = { maze: null, tilePx: 0, canvas: null };
function staticLayer(world, tilePx) {
  if (staticCache.maze === world.maze && staticCache.tilePx === tilePx) return staticCache.canvas;
  const maze = world.maze;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil((maze.tileCols + 4) * tilePx);
  canvas.height = Math.ceil((maze.tileRows + 4) * tilePx);
  const ctx = canvas.getContext('2d');
  const toX = (tx) => (tx + 2) * tilePx;
  const toY = (ty) => (ty + 2) * tilePx;
  drawIsland(ctx, world, toX, toY, tilePx);
  for (let ty = 0; ty < maze.tileRows; ty++) {
    for (let tx = 0; tx < maze.tileCols; tx++) {
      if (maze.isSolid(tx, ty)) continue;
      const x = toX(tx);
      const y = toY(ty);
      ctx.fillStyle = (tx + ty) % 2 === 0 ? COLORS.path : COLORS.pathAlt;
      ctx.fillRect(x, y, tilePx + 1, tilePx + 1);
      const hash = tileHash(tx, ty, 7);
      ctx.fillStyle = COLORS.pathSpeck;
      for (let i = 0; i < 3; i++) {
        const sx = x + tileHash(tx, ty, 10 + i) * tilePx;
        const sy = y + tileHash(tx, ty, 20 + i) * tilePx;
        ctx.beginPath();
        ctx.arc(sx, sy, tilePx * 0.045, 0, Math.PI * 2);
        ctx.fill();
      }
      if (hash > 0.86) {
        ctx.strokeStyle = COLORS.hedgeTop;
        ctx.lineWidth = Math.max(1.4, tilePx * 0.05);
        const gx = x + tilePx * (0.25 + hash * 0.5);
        const gy = y + tilePx * 0.8;
        for (let blade = -1; blade <= 1; blade++) {
          ctx.beginPath();
          ctx.moveTo(gx, gy);
          ctx.quadraticCurveTo(gx + blade * tilePx * 0.08, gy - tilePx * 0.22, gx + blade * tilePx * 0.16, gy - tilePx * 0.34);
          ctx.stroke();
        }
      }
    }
  }
  ctx.fillStyle = 'rgba(20,60,30,0.35)';
  for (let ty = 0; ty < maze.tileRows; ty++) {
    for (let tx = 0; tx < maze.tileCols; tx++) {
      if (!maze.isSolid(tx, ty)) continue;
      ctx.fillRect(toX(tx) + tilePx * 0.08, toY(ty) + tilePx * 0.16, tilePx, tilePx);
    }
  }
  for (let ty = 0; ty < maze.tileRows; ty++) {
    for (let tx = 0; tx < maze.tileCols; tx++) {
      if (!maze.isSolid(tx, ty)) continue;
      drawHedge(ctx, tx, ty, toX(tx), toY(ty), tilePx);
    }
  }
  staticCache = { maze: world.maze, tilePx, canvas };
  return canvas;
}

function drawIsland(ctx, world, toX, toY, tilePx) {
  const { tileCols, tileRows } = world.maze;
  const margin = 1.7;
  const x = toX(-margin);
  const y = toY(-margin);
  const iw = (tileCols + margin * 2) * tilePx;
  const ih = (tileRows + margin * 2) * tilePx;
  // Foam ring, gently breathing.
  const foam = 0.55 + 0.2 * Math.sin(world.time * 1.8);
  ctx.strokeStyle = `rgba(255,255,255,${foam})`;
  ctx.lineWidth = tilePx * 0.32;
  roundRect(ctx, x - tilePx * 0.35, y - tilePx * 0.35, iw + tilePx * 0.7, ih + tilePx * 0.7, tilePx * 2.4);
  ctx.stroke();
  const sandGrad = ctx.createLinearGradient(x, y, x, y + ih);
  sandGrad.addColorStop(0, '#f7e3a1');
  sandGrad.addColorStop(1, COLORS.sandDark);
  ctx.fillStyle = sandGrad;
  roundRect(ctx, x, y, iw, ih, tilePx * 2.1);
  ctx.fill();
  ctx.strokeStyle = 'rgba(160,110,40,0.55)';
  ctx.lineWidth = Math.max(2, tilePx * 0.07);
  ctx.stroke();

  // Palms and rocks scattered on the shore, deterministic per island.
  const spots = [
    [-1.1, 1.5], [tileCols + 0.4, 2.5], [-1.2, tileRows - 3], [tileCols + 0.3, tileRows - 2],
    [tileCols * 0.3, -1.25], [tileCols * 0.72, tileRows + 0.45], [-1.15, tileRows * 0.45],
    [tileCols + 0.35, tileRows * 0.55],
  ];
  spots.forEach(([sx, sy], i) => {
    if (i % 3 === 2) drawRock(ctx, toX(sx), toY(sy), tilePx);
    else drawPalm(ctx, world, toX(sx), toY(sy), tilePx, i);
  });
}

function drawPalm(ctx, world, x, y, tilePx, seed) {
  const sway = Math.sin(world.time * 1.3 + seed * 1.7) * tilePx * 0.05;
  const topX = x + tilePx * 0.34 + sway;
  const topY = y - tilePx * 1.25;
  ctx.strokeStyle = COLORS.trunk;
  ctx.lineWidth = tilePx * 0.13;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + tilePx * 0.1, y - tilePx * 0.7, topX, topY);
  ctx.stroke();
  ctx.strokeStyle = COLORS.hedgeTop;
  ctx.lineWidth = tilePx * 0.09;
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2 + seed;
    const fx = topX + Math.cos(angle) * tilePx * 0.72;
    const fy = topY + Math.sin(angle) * tilePx * 0.3 + tilePx * 0.22;
    ctx.beginPath();
    ctx.moveTo(topX, topY);
    ctx.quadraticCurveTo(topX + Math.cos(angle) * tilePx * 0.5, topY - tilePx * 0.34, fx, fy);
    ctx.stroke();
  }
  ctx.fillStyle = '#8a5a2b';
  ctx.beginPath();
  ctx.arc(topX - tilePx * 0.09, topY + tilePx * 0.1, tilePx * 0.09, 0, Math.PI * 2);
  ctx.arc(topX + tilePx * 0.1, topY + tilePx * 0.12, tilePx * 0.08, 0, Math.PI * 2);
  ctx.fill();
}

function drawRock(ctx, x, y, tilePx) {
  ctx.fillStyle = '#8d99ae';
  ctx.beginPath();
  ctx.ellipse(x, y, tilePx * 0.42, tilePx * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#aeb9cc';
  ctx.beginPath();
  ctx.ellipse(x - tilePx * 0.1, y - tilePx * 0.1, tilePx * 0.26, tilePx * 0.17, -0.4, 0, Math.PI * 2);
  ctx.fill();
}

function drawHedge(ctx, tx, ty, x, y, tilePx) {
  ctx.fillStyle = COLORS.hedgeBase;
  ctx.fillRect(x, y, tilePx + 1, tilePx + 1);
  const cx = x + tilePx / 2;
  const cy = y + tilePx / 2;
  const wobble = tileHash(tx, ty, 3) * tilePx * 0.1;
  ctx.fillStyle = COLORS.hedgeMid;
  ctx.beginPath();
  ctx.ellipse(cx, cy, tilePx * 0.58, tilePx * 0.54, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.hedgeTop;
  ctx.beginPath();
  ctx.ellipse(cx - tilePx * 0.06, cy - tilePx * 0.1, tilePx * 0.44, tilePx * 0.38, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.hedgeLight;
  for (let i = 0; i < 4; i++) {
    const sx = x + tileHash(tx, ty, 30 + i) * tilePx;
    const sy = y + tileHash(tx, ty, 40 + i) * tilePx * 0.8;
    ctx.beginPath();
    ctx.arc(sx, sy, tilePx * (0.05 + tileHash(tx, ty, 50 + i) * 0.05), 0, Math.PI * 2);
    ctx.fill();
  }
  const flower = tileHash(tx, ty, 60);
  if (flower > 0.78) {
    const fx = x + tilePx * (0.25 + tileHash(tx, ty, 61) * 0.5);
    const fy = y + tilePx * (0.25 + tileHash(tx, ty, 62) * 0.45);
    ctx.fillStyle = FLOWER_COLORS[Math.floor(flower * 97) % FLOWER_COLORS.length];
    for (let petal = 0; petal < 5; petal++) {
      const angle = (petal / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(fx + Math.cos(angle) * tilePx * 0.07, fy + Math.sin(angle) * tilePx * 0.07, tilePx * 0.055, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#fff3b0';
    ctx.beginPath();
    ctx.arc(fx, fy, tilePx * 0.045, 0, Math.PI * 2);
    ctx.fill();
  }
  void wobble;
}

function drawStartFlag(ctx, world, toX, toY, tilePx) {
  const c = cellCentre(world.maze.start);
  const x = toX(c.x - 0.62);
  const y = toY(c.y + 0.55);
  ctx.strokeStyle = '#5d4037';
  ctx.lineWidth = Math.max(2, tilePx * 0.06);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - tilePx * 1.15);
  ctx.stroke();
  const wave = Math.sin(world.time * 5) * tilePx * 0.05;
  ctx.fillStyle = '#e63946';
  ctx.beginPath();
  ctx.moveTo(x, y - tilePx * 1.15);
  ctx.quadraticCurveTo(x + tilePx * 0.34, y - tilePx * 1.08 + wave, x + tilePx * 0.62, y - tilePx * 0.98 + wave);
  ctx.lineTo(x, y - tilePx * 0.86);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(x, y - tilePx * 0.86);
  ctx.quadraticCurveTo(x + tilePx * 0.3, y - tilePx * 0.8 + wave, x + tilePx * 0.5, y - tilePx * 0.72 + wave);
  ctx.lineTo(x, y - tilePx * 0.6);
  ctx.closePath();
  ctx.fill();
}

function drawTreasure(ctx, world, toX, toY, tilePx, fogOn) {
  const maze = world.maze;
  const seen = (cell) => {
    if (!fogOn) return true;
    const tx = cell.x * 2 + 1;
    const ty = cell.y * 2 + 1;
    return world.explored[ty * maze.tileCols + tx] === 1;
  };
  for (const coin of maze.coins) {
    if (coin.taken || !seen(coin)) continue;
    const c = cellCentre(coin);
    const x = toX(c.x);
    const y = toY(c.y) + Math.sin(world.time * 2.6 + coin.x * 1.3 + coin.y) * tilePx * 0.05;
    const r = tilePx * 0.3;
    const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 2.1);
    glow.addColorStop(0, 'rgba(255,217,61,0.4)');
    glow.addColorStop(1, 'rgba(255,217,61,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, r * 2.1, 0, Math.PI * 2);
    ctx.fill();
    const squash = 0.35 + 0.65 * Math.abs(Math.cos(world.time * 3.2 + coin.x + coin.y * 2));
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(squash, 1);
    ctx.fillStyle = COLORS.goldDeep;
    ctx.beginPath();
    ctx.arc(0, tilePx * 0.04, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLORS.gold;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#c47f0a';
    ctx.lineWidth = Math.max(1.4, tilePx * 0.045);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.68, 0, Math.PI * 2);
    ctx.stroke();
    star(ctx, 0, 0, r * 0.42, '#c47f0a');
    ctx.restore();
  }
  maze.gems.forEach((gem, i) => {
    if (gem.taken || !seen(gem)) return;
    const c = cellCentre(gem);
    const x = toX(c.x);
    const y = toY(c.y) + Math.sin(world.time * 2.2 + i * 2.1) * tilePx * 0.07;
    const r = tilePx * 0.34;
    const color = GEM_COLORS[i % GEM_COLORS.length];
    const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 2.4);
    glow.addColorStop(0, 'rgba(165,243,252,0.45)');
    glow.addColorStop(1, 'rgba(165,243,252,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, r * 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.lineTo(x + r * 0.72, y - r * 0.18);
    ctx.lineTo(x, y + r);
    ctx.lineTo(x - r * 0.72, y - r * 0.18);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.lineTo(x + r * 0.72, y - r * 0.18);
    ctx.lineTo(x, y - r * 0.18);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = Math.max(1.2, tilePx * 0.04);
    ctx.beginPath();
    ctx.moveTo(x - r * 0.72, y - r * 0.18);
    ctx.lineTo(x + r * 0.72, y - r * 0.18);
    ctx.stroke();
  });
}

function drawGate(ctx, world, toX, toY, tilePx) {
  const c = cellCentre(world.maze.exit);
  const cx = toX(c.x);
  const groundY = toY(c.y + 0.72);
  const unit = tilePx;

  // Pillar of light, visible through the mist from anywhere on the island.
  const pulse = 0.75 + 0.25 * Math.sin(world.time * 2.4);
  const beam = ctx.createLinearGradient(cx, groundY - unit * 7, cx, groundY);
  beam.addColorStop(0, 'rgba(255,217,61,0)');
  beam.addColorStop(1, `rgba(255,217,61,${0.34 * pulse})`);
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(cx - unit * 0.32, groundY);
  ctx.lineTo(cx - unit * 0.85, groundY - unit * 7);
  ctx.lineTo(cx + unit * 0.85, groundY - unit * 7);
  ctx.lineTo(cx + unit * 0.32, groundY);
  ctx.closePath();
  ctx.fill();

  // Glowing rune circle on the ground.
  ctx.strokeStyle = `rgba(255,190,40,${0.65 * pulse})`;
  ctx.lineWidth = Math.max(2, unit * 0.07);
  ctx.beginPath();
  ctx.ellipse(cx, groundY, unit * 0.78, unit * 0.3, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = `rgba(255,230,140,${0.5 * pulse})`;
  ctx.beginPath();
  ctx.ellipse(cx, groundY, unit * 0.52, unit * 0.19, 0, 0, Math.PI * 2);
  ctx.stroke();

  // The split gate itself: two stepped stone towers with gold trim.
  const tower = (side) => {
    const baseX = cx + side * unit * 0.34;
    const steps = 5;
    for (let i = 0; i < steps; i++) {
      const wdt = unit * (0.62 - i * 0.085);
      const hgt = unit * 0.42;
      const x = side < 0 ? baseX - wdt : baseX;
      const y = groundY - (i + 1) * hgt;
      const grad = ctx.createLinearGradient(x, y, x + wdt, y);
      grad.addColorStop(0, '#7a5a44');
      grad.addColorStop(0.5, '#9c7a5c');
      grad.addColorStop(1, '#6b4c36');
      ctx.fillStyle = grad;
      roundRect(ctx, x, y, wdt, hgt + 1, unit * 0.05);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,217,61,0.85)';
      ctx.fillRect(x, y, wdt, Math.max(1.6, unit * 0.045));
    }
    // Pennant on top.
    const topY = groundY - steps * unit * 0.42;
    const poleX = baseX + side * unit * 0.1;
    ctx.strokeStyle = '#5d4037';
    ctx.lineWidth = Math.max(1.6, unit * 0.05);
    ctx.beginPath();
    ctx.moveTo(poleX, topY);
    ctx.lineTo(poleX, topY - unit * 0.55);
    ctx.stroke();
    const wave = Math.sin(world.time * 6 + side) * unit * 0.05;
    ctx.fillStyle = '#e63946';
    ctx.beginPath();
    ctx.moveTo(poleX, topY - unit * 0.55);
    ctx.quadraticCurveTo(poleX + side * unit * 0.3, topY - unit * 0.5 + wave, poleX + side * unit * 0.52, topY - unit * 0.42 + wave);
    ctx.lineTo(poleX, topY - unit * 0.3);
    ctx.closePath();
    ctx.fill();
  };
  tower(-1);
  tower(1);

  // Floating golden orb between the towers.
  const orbY = groundY - unit * 1.55 + Math.sin(world.time * 2.2) * unit * 0.09;
  const halo = ctx.createRadialGradient(cx, orbY, 0, cx, orbY, unit * 0.85);
  halo.addColorStop(0, `rgba(255,230,140,${0.75 * pulse})`);
  halo.addColorStop(1, 'rgba(255,230,140,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, orbY, unit * 0.85, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.gold;
  ctx.beginPath();
  ctx.arc(cx, orbY, unit * 0.21, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff7cc';
  ctx.beginPath();
  ctx.arc(cx - unit * 0.06, orbY - unit * 0.07, unit * 0.08, 0, Math.PI * 2);
  ctx.fill();
  star(ctx, cx, orbY, unit * 0.13, '#c47f0a');
}

function drawPlayer(ctx, world, toX, toY, tilePx) {
  const p = world.player;
  const x = toX(p.x);
  const groundY = toY(p.y) + tilePx * 0.34;
  const unit = tilePx;
  const bob = p.moving ? Math.abs(Math.sin(p.walkCycle * Math.PI)) * unit * 0.07 : Math.sin(world.time * 2.2) * unit * 0.015;
  const swing = p.moving ? Math.sin(p.walkCycle * Math.PI) : 0;

  ctx.fillStyle = 'rgba(60,40,10,0.32)';
  ctx.beginPath();
  ctx.ellipse(x, groundY, unit * 0.34, unit * 0.13, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(x, groundY - bob);
  ctx.scale(p.facing, 1);

  // Legs and shoes.
  ctx.strokeStyle = '#8d5a33';
  ctx.lineWidth = unit * 0.13;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    const phase = swing * side;
    ctx.beginPath();
    ctx.moveTo(side * unit * 0.1, -unit * 0.34);
    ctx.lineTo(side * unit * 0.1 + phase * unit * 0.17, -unit * 0.05 - Math.max(0, phase) * unit * 0.08);
    ctx.stroke();
    ctx.fillStyle = '#c0392b';
    ctx.beginPath();
    ctx.ellipse(side * unit * 0.1 + phase * unit * 0.19 + unit * 0.04, -unit * 0.04 - Math.max(0, phase) * unit * 0.08, unit * 0.11, unit * 0.06, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Shorts.
  ctx.fillStyle = '#7c4a21';
  roundRect(ctx, -unit * 0.21, -unit * 0.52, unit * 0.42, unit * 0.24, unit * 0.07);
  ctx.fill();
  // Backpack behind the body.
  ctx.fillStyle = '#b45309';
  roundRect(ctx, -unit * 0.34, -unit * 0.92, unit * 0.2, unit * 0.46, unit * 0.08);
  ctx.fill();
  ctx.fillStyle = '#92400e';
  roundRect(ctx, -unit * 0.34, -unit * 0.92, unit * 0.2, unit * 0.16, unit * 0.08);
  ctx.fill();
  // Torso: teal shirt with a gold belt.
  const shirt = ctx.createLinearGradient(0, -unit, 0, -unit * 0.45);
  shirt.addColorStop(0, '#14b8a6');
  shirt.addColorStop(1, '#0f766e');
  ctx.fillStyle = shirt;
  roundRect(ctx, -unit * 0.23, -unit * 0.98, unit * 0.46, unit * 0.52, unit * 0.13);
  ctx.fill();
  ctx.fillStyle = COLORS.gold;
  ctx.fillRect(-unit * 0.23, -unit * 0.56, unit * 0.46, unit * 0.07);
  // Arms swinging against the legs.
  ctx.strokeStyle = '#c68642';
  ctx.lineWidth = unit * 0.11;
  for (const side of [-1, 1]) {
    const phase = -swing * side;
    ctx.beginPath();
    ctx.moveTo(side * unit * 0.2, -unit * 0.88);
    ctx.lineTo(side * unit * 0.3 + phase * unit * 0.14, -unit * 0.52);
    ctx.stroke();
  }
  // Head, hair and the red explorer cap.
  ctx.fillStyle = '#e8b07d';
  ctx.beginPath();
  ctx.arc(unit * 0.03, -unit * 1.18, unit * 0.24, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3b2314';
  ctx.beginPath();
  ctx.arc(unit * 0.13, -unit * 1.16, unit * 0.035, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e63946';
  ctx.beginPath();
  ctx.arc(unit * 0.02, -unit * 1.26, unit * 0.26, Math.PI, Math.PI * 2);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(unit * 0.24, -unit * 1.26, unit * 0.17, unit * 0.055, 0.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(unit * 0.02, -unit * 1.47, unit * 0.06, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

let fogCanvas = null;
function drawFog(ctx, world, toX, toY, tilePx, minTx, maxTx, minTy, maxTy) {
  const { tileCols, tileRows } = world.maze;
  if (!fogCanvas) fogCanvas = document.createElement('canvas');
  if (fogCanvas.width !== tileCols || fogCanvas.height !== tileRows) {
    fogCanvas.width = tileCols;
    fogCanvas.height = tileRows;
  }
  const fogCtx = fogCanvas.getContext('2d');
  const image = fogCtx.createImageData(tileCols, tileRows);
  const data = image.data;
  for (let i = 0; i < tileCols * tileRows; i++) {
    const o = i * 4;
    data[o] = 13;
    data[o + 1] = 20;
    data[o + 2] = 48;
    const target = world.visible[i] ? 0 : world.explored[i] ? 104 : 226;
    const age = world.time - world.revealAt[i];
    // Newly revealed tiles fade in over ~200 ms, so the map visibly fills as you walk.
    data[o + 3] = world.explored[i] && age < 0.2 ? Math.round(226 + (target - 226) * (age / 0.2)) : target;
  }
  fogCtx.putImageData(image, 0, 0);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(
    fogCanvas,
    toX(0) - tilePx * 0.5,
    toY(0) - tilePx * 0.5,
    (tileCols + 1) * tilePx,
    (tileRows + 1) * tilePx,
  );
  ctx.restore();

  // Drifting mist banks over the dark.
  ctx.fillStyle = 'rgba(190,205,255,0.035)';
  for (let i = 0; i < 7; i++) {
    const hx = tileHash(i, 3, 71);
    const hy = tileHash(i, 5, 72);
    const mx = toX(hx * tileCols) + Math.sin(world.time * 0.16 + i * 2.4) * tilePx * 2.2;
    const my = toY(hy * tileRows) + Math.cos(world.time * 0.12 + i) * tilePx;
    ctx.beginPath();
    ctx.ellipse(mx, my, tilePx * (2 + hx * 2), tilePx * (0.7 + hy * 0.6), 0, 0, Math.PI * 2);
    ctx.fill();
  }
  void minTx;
  void maxTx;
  void minTy;
  void maxTy;
}

function drawParticles(ctx, world, toX, toY, tilePx) {
  for (const pt of world.particles) {
    const age = (world.time - pt.born) / pt.life;
    const alpha = Math.max(0, 1 - age);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = pt.color;
    const x = toX(pt.x);
    const y = toY(pt.y);
    if (pt.confetti) {
      ctx.translate(x, y);
      ctx.rotate(pt.spin);
      ctx.fillRect(-tilePx * pt.size, -tilePx * pt.size * 0.5, tilePx * pt.size * 2, tilePx * pt.size);
    } else {
      ctx.beginPath();
      ctx.arc(x, y, tilePx * pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawFloaters(ctx, world, toX, toY, tilePx) {
  for (const f of world.floaters) {
    const age = world.time - f.born;
    const alpha = Math.max(0, 1 - age / 1.1);
    ctx.save();
    ctx.globalAlpha = alpha;
    const x = toX(f.x);
    const y = toY(f.y) - age * tilePx * 0.9;
    ctx.font = `900 ${Math.max(13, tilePx * 0.42)}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(60,35,5,0.85)';
    ctx.strokeText(f.text, x, y);
    ctx.fillStyle = COLORS.gold;
    ctx.fillText(f.text, x, y);
    ctx.restore();
  }
}

function panel(ctx, x, y, w, h, s) {
  ctx.fillStyle = COLORS.panel;
  roundRect(ctx, x, y, w, h, 14 * s);
  ctx.fill();
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.lineWidth = 2.4 * s;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,248,225,0.16)';
  ctx.lineWidth = 1.2 * s;
  roundRect(ctx, x + 4 * s, y + 4 * s, w - 8 * s, h - 8 * s, 11 * s);
  ctx.stroke();
}

function drawButton(ctx, button, hovered, s) {
  const { x, y, w, h } = button;
  const lift = hovered ? -2 * s : 0;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  roundRect(ctx, x, y + 4 * s, w, h, 14 * s);
  ctx.fill();
  if (button.kind === 'primary') {
    const grad = ctx.createLinearGradient(x, y + lift, x, y + h + lift);
    grad.addColorStop(0, hovered ? '#ffd93d' : '#f5b921');
    grad.addColorStop(1, hovered ? '#f0a51e' : '#d98a06');
    ctx.fillStyle = grad;
  } else {
    ctx.fillStyle = hovered ? 'rgba(84,58,38,0.96)' : COLORS.panel;
  }
  roundRect(ctx, x, y + lift, w, h, 14 * s);
  ctx.fill();
  ctx.strokeStyle = button.kind === 'primary' ? '#8a5a00' : COLORS.panelEdge;
  ctx.lineWidth = 2.4 * s;
  ctx.stroke();
  const size = button.kind === 'small' ? 16 * s : 21 * s;
  text(ctx, button.label, x + w / 2, y + h / 2 + lift + 1, size, button.kind === 'primary' ? '#4a2c00' : COLORS.cream);
}

function drawHud(ctx, world, view, s, cam, tilePx) {
  const { w, h } = view;
  // Run panel, top-left: island, clock, and the counted run.
  const pw = 308 * s;
  const ph = 108 * s;
  panel(ctx, 14 * s, 14 * s, pw, ph, s);
  text(ctx, `LEVEL ${world.levelIndex + 1} · ${world.level.name.toUpperCase()}`, 30 * s, 38 * s, 16 * s, COLORS.gold, 'left');
  text(ctx, formatTime(world.runTime), 30 * s, 76 * s, 42 * s, COLORS.cream, 'left', 900);
  const stats = `Langkah ${world.steps}   Koin ${world.coinsGot}/${world.maze.coins.length}   Permata ${world.gemsGot}/${world.maze.gems.length}`;
  text(ctx, stats, 30 * s, 104 * s, 15.5 * s, '#ffe9b0', 'left', 700);

  drawMinimap(ctx, world, view, s);

  // Compass arrow to the gate when it is off-screen.
  const exit = cellCentre(world.maze.exit);
  const exitScreenX = (exit.x - cam.x) * tilePx + w / 2;
  const exitScreenY = (exit.y - cam.y) * tilePx + h / 2;
  const onScreen =
    exitScreenX > 336 * s && exitScreenX < w - 282 * s && exitScreenY > 36 * s && exitScreenY < h - 66 * s;
  if (!onScreen && world.screen === SCREEN_PLAY) {
    const angle = Math.atan2(exitScreenY - h / 2, exitScreenX - w / 2);
    const edgeX = Math.max(52 * s, Math.min(w - 52 * s, exitScreenX));
    let edgeY = Math.max(140 * s, Math.min(h - 96 * s, exitScreenY));
    if (edgeX > w - 282 * s) edgeY = Math.max(edgeY, 258 * s);
    if (edgeX < 336 * s) edgeY = Math.max(edgeY, 158 * s);
    const distCells = Math.round(Math.hypot(exit.x - world.player.x, exit.y - world.player.y) / 2);
    ctx.save();
    ctx.translate(edgeX, edgeY);
    ctx.fillStyle = 'rgba(46,32,24,0.85)';
    ctx.beginPath();
    ctx.arc(0, 0, 30 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = COLORS.panelEdge;
    ctx.lineWidth = 2.2 * s;
    ctx.stroke();
    ctx.rotate(angle);
    ctx.fillStyle = COLORS.gold;
    ctx.beginPath();
    ctx.moveTo(17 * s, 0);
    ctx.lineTo(-8 * s, -10 * s);
    ctx.lineTo(-3 * s, 0);
    ctx.lineTo(-8 * s, 10 * s);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    text(ctx, `Gerbang ${distCells}m`, edgeX, edgeY + 44 * s, 14 * s, COLORS.cream);
  }

  if (world.screen === SCREEN_PLAY) {
    const hint = 'WASD / Panah — jalan · Shift — lari · Tahan mouse — arahkan';
    ctx.font = `700 ${14.5 * s}px ${FONT}`;
    const hintW = ctx.measureText(hint).width + 28 * s;
    ctx.fillStyle = 'rgba(20,30,40,0.55)';
    roundRect(ctx, 14 * s, h - 48 * s, hintW, 34 * s, 10 * s);
    ctx.fill();
    text(ctx, hint, 14 * s + hintW / 2, h - 30 * s, 14.5 * s, 'rgba(255,248,225,0.92)');
    for (const button of buttonsFor(world, w, h)) drawButton(ctx, button, view.hoverId === button.id, s);
  }
}

function drawMinimap(ctx, world, view, s) {
  const { w } = view;
  const maze = world.maze;
  const pw = 254 * s;
  const ph = 208 * s;
  const px = w - pw - 14 * s;
  const py = 14 * s;
  panel(ctx, px, py, pw, ph, s);
  text(ctx, 'PETA', px + 16 * s, py + 24 * s, 16 * s, COLORS.gold, 'left');
  text(ctx, `${world.exploredPercent}% terjelajah`, px + pw - 16 * s, py + 24 * s, 14.5 * s, '#ffe9b0', 'right', 700);

  const mapX = px + 12 * s;
  const mapY = py + 40 * s;
  const mapW = pw - 24 * s;
  const mapH = ph - 54 * s;
  const cell = Math.min(mapW / maze.tileCols, mapH / maze.tileRows);
  const ox = mapX + (mapW - cell * maze.tileCols) / 2;
  const oy = mapY + (mapH - cell * maze.tileRows) / 2;
  ctx.fillStyle = '#101a3d';
  ctx.fillRect(ox, oy, cell * maze.tileCols, cell * maze.tileRows);
  for (let ty = 0; ty < maze.tileRows; ty++) {
    for (let tx = 0; tx < maze.tileCols; tx++) {
      const id = ty * maze.tileCols + tx;
      if (!world.explored[id]) continue;
      ctx.fillStyle = maze.isSolid(tx, ty) ? '#1d5c31' : world.visible[id] ? '#fff3c4' : '#e8d29a';
      ctx.fillRect(ox + tx * cell, oy + ty * cell, cell + 0.6, cell + 0.6);
    }
  }
  // Explored treasure, the gate star and the explorer dot.
  ctx.fillStyle = COLORS.goldDeep;
  for (const coin of maze.coins) {
    if (coin.taken) continue;
    const tx = coin.x * 2 + 1;
    const ty = coin.y * 2 + 1;
    if (!world.explored[ty * maze.tileCols + tx]) continue;
    ctx.beginPath();
    ctx.arc(ox + (tx + 0.5) * cell, oy + (ty + 0.5) * cell, Math.max(1.6, cell * 0.34), 0, Math.PI * 2);
    ctx.fill();
  }
  const exit = cellCentre(maze.exit);
  const exitPulse = 0.5 + 0.5 * Math.sin(world.time * 4.2);
  ctx.strokeStyle = `rgba(255,217,61,${0.35 + 0.45 * exitPulse})`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(ox + exit.x * cell, oy + exit.y * cell, Math.max(6, cell * (1.7 + exitPulse * 0.9)), 0, Math.PI * 2);
  ctx.stroke();
  star(ctx, ox + exit.x * cell, oy + exit.y * cell, Math.max(5, cell * 1.5), COLORS.gold);
  const pulse = 1 + 0.25 * Math.sin(world.time * 5);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ox + world.player.x * cell, oy + world.player.y * cell, Math.max(3, cell * 0.85) * pulse, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#c0392b';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(212,160,23,0.7)';
  ctx.lineWidth = 1.6 * s;
  ctx.strokeRect(ox, oy, cell * maze.tileCols, cell * maze.tileRows);
}

function drawTitle(ctx, world, view, s) {
  const { w, h } = view;
  const shade = ctx.createLinearGradient(0, 0, 0, h);
  shade.addColorStop(0, 'rgba(8,30,48,0.55)');
  shade.addColorStop(0.4, 'rgba(8,30,48,0.08)');
  shade.addColorStop(0.72, 'rgba(8,30,48,0.25)');
  shade.addColorStop(1, 'rgba(8,30,48,0.72)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, w, h);

  const titleLine = (str, y, size) => {
    ctx.font = `900 ${size}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = size * 0.16;
    ctx.strokeStyle = '#4a2c00';
    ctx.lineJoin = 'round';
    ctx.strokeText(str, w / 2, y + size * 0.05);
    const grad = ctx.createLinearGradient(0, y - size / 2, 0, y + size / 2);
    grad.addColorStop(0, '#fff3b0');
    grad.addColorStop(0.55, COLORS.gold);
    grad.addColorStop(1, '#e8890c');
    ctx.fillStyle = grad;
    ctx.fillText(str, w / 2, y);
  };
  titleLine('LIKA LIKU', 92 * s, 76 * s);
  titleLine('TEMBOK', 178 * s, 118 * s);
  text(ctx, 'Jelajahi 5 pulau Nusantara, temukan gerbang emasnya!', w / 2, 252 * s, 23 * s, COLORS.cream);

  for (const button of buttonsFor(world, w, h)) {
    if (button.kind === 'card') drawLevelCard(ctx, world, button, view.hoverId === button.id, s);
    else drawButton(ctx, button, view.hoverId === button.id, s);
  }

  text(
    ctx,
    'WASD / Panah — berjalan · Shift — lari · Tahan mouse — arahkan · R — ulang · P — jeda',
    w / 2,
    h - 36 * s,
    16.5 * s,
    'rgba(255,248,225,0.95)',
    'center',
    700,
  );
}

function drawLevelCard(ctx, world, button, hovered, s) {
  const level = LEVELS[button.level];
  const lift = hovered ? -5 * s : 0;
  const { x, w, h } = button;
  const y = button.y + lift;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  roundRect(ctx, x, y + 5 * s, w, h, 16 * s);
  ctx.fill();
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, hovered ? 'rgba(84,58,38,0.97)' : 'rgba(58,40,26,0.95)');
  grad.addColorStop(1, 'rgba(38,26,16,0.95)');
  ctx.fillStyle = grad;
  roundRect(ctx, x, y, w, h, 16 * s);
  ctx.fill();
  ctx.strokeStyle = hovered ? COLORS.gold : COLORS.panelEdge;
  ctx.lineWidth = hovered ? 3.2 * s : 2.2 * s;
  ctx.stroke();

  text(ctx, `LEVEL ${button.level + 1}`, x + w / 2, y + 24 * s, 13.5 * s, COLORS.gold);
  text(ctx, level.name, x + w / 2, y + 52 * s, 27 * s, COLORS.cream, 'center', 900);
  text(ctx, level.tagline, x + w / 2, y + 76 * s, 14 * s, '#ffe9b0', 'center', 600);
  const best = world.best[String(button.level)];
  const foot = best ? `Terbaik ${formatTime(best.time)}` : `Labirin ${level.cols}×${level.rows}`;
  text(ctx, foot, x + w / 2, y + 99 * s, 14.5 * s, best ? '#8fe388' : 'rgba(255,248,225,0.75)', 'center', 700);
}

function drawPause(ctx, world, view, s) {
  const { w, h } = view;
  ctx.fillStyle = 'rgba(8,20,36,0.62)';
  ctx.fillRect(0, 0, w, h);
  text(ctx, 'JEDA', w / 2, h / 2 - 108 * s, 54 * s, COLORS.cream, 'center', 900);
  text(ctx, `${world.level.name} · ${formatTime(world.runTime)} · ${world.steps} langkah`, w / 2, h / 2 - 62 * s, 19 * s, '#ffe9b0');
  for (const button of buttonsFor(world, w, h)) drawButton(ctx, button, view.hoverId === button.id, s);
}

function drawWin(ctx, world, view, s) {
  const { w, h } = view;
  ctx.fillStyle = 'rgba(8,20,36,0.45)';
  ctx.fillRect(0, 0, w, h);
  const pw = 600 * s;
  const ph = 392 * s;
  const px = w / 2 - pw / 2;
  const py = h / 2 - ph / 2 - 40 * s;
  panel(ctx, px, py, pw, ph, s);

  const last = world.levelIndex >= LEVELS.length - 1;
  text(ctx, last ? 'SEMUA PULAU SELESAI!' : 'GERBANG DITEMUKAN!', w / 2, py + 52 * s, 40 * s, COLORS.gold, 'center', 900);
  text(ctx, `Level ${world.levelIndex + 1} · ${world.level.name} — ${world.level.tagline}`, w / 2, py + 90 * s, 18 * s, COLORS.cream);

  const stars = world.stars;
  for (let i = 0; i < 3; i++) {
    const cx = w / 2 + (i - 1) * 84 * s;
    const cy = py + 146 * s;
    const r = (i === 1 ? 36 : 29) * s;
    star(ctx, cx, cy + 3 * s, r, 'rgba(0,0,0,0.35)');
    star(ctx, cx, cy, r, i < stars ? COLORS.gold : 'rgba(255,248,225,0.22)');
  }

  const best = world.best[String(world.levelIndex)];
  const rows = [
    ['Waktu', formatTime(world.runTime)],
    ['Langkah', String(world.steps)],
    ['Koin', `${world.coinsGot} / ${world.maze.coins.length}`],
    ['Permata', `${world.gemsGot} / ${world.maze.gems.length}`],
    ['Peta terjelajah', `${world.exploredPercent}%`],
    ['Waktu terbaik', best ? formatTime(best.time) : '—'],
  ];
  rows.forEach(([label, value], i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const cx = px + pw * (0.2 + col * 0.3);
    const cy = py + (216 + row * 66) * s;
    text(ctx, label.toUpperCase(), cx, cy, 13.5 * s, 'rgba(255,233,176,0.85)');
    text(ctx, value, cx, cy + 30 * s, 27 * s, COLORS.cream, 'center', 900);
  });

  if (world.newBest) {
    const badgeW = 170 * s;
    ctx.fillStyle = '#e63946';
    roundRect(ctx, w / 2 - badgeW / 2, py + ph - 30 * s, badgeW, 34 * s, 17 * s);
    ctx.fill();
    text(ctx, 'REKOR BARU!', w / 2, py + ph - 12 * s, 16 * s, '#ffffff');
  }

  for (const button of buttonsFor(world, w, h)) drawButton(ctx, button, view.hoverId === button.id, s);
}
