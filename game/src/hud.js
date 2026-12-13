// 2D HUD overlay drawn above the 3D scene: title screen with 10 level cards and
// challenges, play HUD (clock, steps, treasure, live challenge chip), corner minimap
// that fills with the fog, gate compass, pause and win panels. buttonsFor() is the
// single layout source shared by drawing and click handling.

import { LEVELS } from './config.js';
import { cellCentre } from './maze.js';
import { formatTime } from './world.js';

const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';

export function challengeShort(level) {
  const ch = level.challenge;
  switch (ch.type) {
    case 'time': return '◆ Kejar par';
    case 'coins': return '● Semua koin';
    case 'gems': return '◆ Semua permata';
    case 'steps': return '▲ Langkah hemat';
    case 'explore': return `★ Jelajah ≥${ch.percent}%`;
    case 'bumps': return `■ Tabrakan ≤${ch.max}`;
    case 'fog': return '☁ Kabut pekat';
    case 'combo': return '★ Combo koin+waktu';
    default: return '';
  }
}

function cardLayout(w, h) {
  const cols = 5;
  const gap = 14;
  const gridW = Math.min(w - 48, 1180);
  const cardW = (gridW - gap * (cols - 1)) / cols;
  const cardH = Math.min(184, (h - 300) / 2);
  const x0 = (w - gridW) / 2;
  const y0 = Math.max(196, h * 0.265);
  return { cols, gap, cardW, cardH, x0, y0 };
}

export function buttonsFor(world, w, h) {
  const buttons = [];
  if (world.screen === 'title') {
    const { cols, gap, cardW, cardH, x0, y0 } = cardLayout(w, h);
    LEVELS.forEach((level, i) => {
      buttons.push({
        id: `level-${i}`,
        x: x0 + (i % cols) * (cardW + gap),
        y: y0 + Math.floor(i / cols) * (cardH + gap),
        w: cardW, h: cardH,
      });
    });
    buttons.push({ id: 'start', x: w / 2 - 140, y: h - 86, w: 280, h: 58 });
  } else if (world.screen === 'play') {
    buttons.push({ id: 'pause', x: w - 196, y: 252, w: 56, h: 40 });
    buttons.push({ id: 'restart', x: w - 132, y: 252, w: 56, h: 40 });
    buttons.push({ id: 'menu', x: w - 68, y: 252, w: 56, h: 40 });
  } else if (world.screen === 'pause') {
    buttons.push({ id: 'resume', x: w / 2 - 110, y: h / 2 + 6, w: 220, h: 52 });
    buttons.push({ id: 'restart', x: w / 2 - 110, y: h / 2 + 70, w: 220, h: 52 });
    buttons.push({ id: 'menu', x: w / 2 - 110, y: h / 2 + 134, w: 220, h: 52 });
  } else if (world.screen === 'win') {
    const last = world.levelIndex >= LEVELS.length - 1;
    buttons.push({ id: last ? 'menu' : 'next', x: w / 2 - 238, y: h / 2 + 158, w: 220, h: 54 });
    buttons.push({ id: 'restart', x: w / 2 + 18, y: h / 2 + 158, w: 220, h: 54 });
    buttons.push({ id: 'menu', x: w / 2 - 110, y: h / 2 + 222, w: 220, h: 44 });
  }
  return buttons;
}

function alpha(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

function rr(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function panel(g, x, y, w, h, r = 16, theme = null) {
  const grad = g.createLinearGradient(x, y, x, y + h);
  if (theme) {
    grad.addColorStop(0, alpha(theme.wallDark, 0.96));
    grad.addColorStop(0.55, alpha(theme.mist, 0.94));
    grad.addColorStop(1, 'rgba(18,14,18,0.96)');
  } else {
    grad.addColorStop(0, 'rgba(74,48,28,0.94)');
    grad.addColorStop(1, 'rgba(43,28,17,0.94)');
  }
  rr(g, x, y, w, h, r);
  g.fillStyle = grad;
  g.fill();
  g.strokeStyle = theme ? theme.accent : '#d4a017';
  g.lineWidth = 2.5;
  g.stroke();
  rr(g, x + 4, y + 4, w - 8, h - 8, r - 4);
  g.strokeStyle = theme ? alpha(theme.accent, 0.38) : 'rgba(255,217,61,0.35)';
  g.lineWidth = 1.2;
  g.stroke();
}

function text(g, str, x, y, size, color = '#fff8e1', align = 'left', weight = 700) {
  g.font = `${weight} ${size}px ${FONT}`;
  g.textAlign = align;
  g.textBaseline = 'middle';
  g.fillStyle = 'rgba(0,0,0,0.45)';
  g.fillText(str, x + 1.5, y + 2);
  g.fillStyle = color;
  g.fillText(str, x, y);
}

function button(g, b, label, hover, primary = false) {
  const grad = g.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
  if (primary) {
    grad.addColorStop(0, hover ? '#ffe066' : '#ffd93d');
    grad.addColorStop(1, hover ? '#f5b301' : '#e8930c');
  } else {
    grad.addColorStop(0, hover ? '#7a5230' : '#63401f');
    grad.addColorStop(1, hover ? '#5d3a17' : '#472b10');
  }
  rr(g, b.x, b.y, b.w, b.h, 14);
  g.fillStyle = grad;
  g.fill();
  g.strokeStyle = primary ? '#fff3b0' : '#d4a017';
  g.lineWidth = 2;
  g.stroke();
  text(g, label, b.x + b.w / 2, b.y + b.h / 2 + 1, Math.min(24, b.h * 0.44),
    primary ? '#4a2c00' : '#fff8e1', 'center', 800);
}

function star(g, cx, cy, r, filled) {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.46;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const x = cx + Math.cos(a) * rad;
    const y = cy + Math.sin(a) * rad;
    if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
  }
  g.closePath();
  if (filled) {
    const grad = g.createLinearGradient(cx, cy - r, cx, cy + r);
    grad.addColorStop(0, '#ffe066');
    grad.addColorStop(1, '#f59e0b');
    g.fillStyle = grad;
    g.fill();
    g.strokeStyle = '#b45309';
  } else {
    g.fillStyle = 'rgba(255,255,255,0.18)';
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.4)';
  }
  g.lineWidth = 2;
  g.stroke();
}

// Mini island scenery for a level card: sky, sun, sea, sand, a running-bond
// mini wall and the golden gate — tinted with that island's own palette so
// no two cards look alike.
function drawCardScene(g, level, x, y, w, h, unlocked) {
  const t = level.theme;
  const sky = g.createLinearGradient(x, y, x, y + h);
  sky.addColorStop(0, t.sky);
  sky.addColorStop(0.62, t.horizon);
  sky.addColorStop(0.63, t.ocean);
  sky.addColorStop(1, t.oceanDeep);
  g.fillStyle = sky;
  g.fillRect(x, y, w, h);
  // sun
  g.fillStyle = t.sun;
  g.beginPath(); g.arc(x + w * 0.82, y + h * 0.26, 9, 0, Math.PI * 2); g.fill();
  g.fillStyle = alpha(t.sun, 0.38);
  g.beginPath(); g.arc(x + w * 0.82, y + h * 0.26, 15, 0, Math.PI * 2); g.fill();
  // sea sparkle lines
  g.strokeStyle = 'rgba(255,255,255,0.55)';
  g.lineWidth = 2;
  g.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const ly = y + h * (0.72 + i * 0.08);
    const lx = x + 12 + ((i * 47) % Math.max(20, w - 70));
    g.beginPath(); g.moveTo(lx, ly); g.lineTo(lx + 22, ly); g.stroke();
  }
  // sand island
  g.fillStyle = t.sand;
  g.beginPath();
  g.ellipse(x + w / 2, y + h * 0.98, w * 0.46, h * 0.34, 0, Math.PI, Math.PI * 2);
  g.fill();
  // mini coursed wall across the island, running bond
  const wallY = y + h * 0.52;
  const wallH = h * 0.34;
  const courses = 3;
  const chH = wallH / courses;
  const bw = w / 5;
  for (let row = 0; row < courses; row++) {
    const off = row % 2 ? -bw / 2 : 0;
    for (let col = -1; col < 6; col++) {
      const bx = x + col * bw + off;
      g.fillStyle = (row + col) % 2 ? t.wall : t.wallLight;
      g.fillRect(bx + 1.5, wallY + row * chH + 1.5, bw - 3, chH - 3);
      g.strokeStyle = t.mortar;
      g.lineWidth = 1.4;
      g.strokeRect(bx + 1.5, wallY + row * chH + 1.5, bw - 3, chH - 3);
      // one bold emblem per mini block, in the island accent
      g.fillStyle = alpha(t.accent, 0.88);
      g.beginPath();
      g.arc(bx + bw / 2, wallY + row * chH + chH / 2, 3.2, 0, Math.PI * 2);
      g.fill();
    }
  }
  g.fillStyle = t.mortar;
  g.fillRect(x, wallY + wallH, w, 3);
  // cap line
  g.fillStyle = t.cap;
  g.fillRect(x, wallY - 4, w, 5);
  // golden gate in the middle
  const gx = x + w / 2;
  g.fillStyle = t.wallDark;
  g.fillRect(gx - 13, wallY - 16, 8, wallH + 16);
  g.fillRect(gx + 5, wallY - 16, 8, wallH + 16);
  g.fillStyle = t.accent;
  g.beginPath();
  g.moveTo(gx - 17, wallY - 16);
  g.lineTo(gx, wallY - 30);
  g.lineTo(gx + 17, wallY - 16);
  g.closePath();
  g.fill();
  g.fillStyle = '#fff3b0';
  g.beginPath(); g.arc(gx, wallY - 6, 4.5, 0, Math.PI * 2); g.fill();
  // palm silhouette
  const px = x + w * 0.14;
  const py = wallY + wallH;
  g.strokeStyle = '#5d3a17';
  g.lineWidth = 4;
  g.beginPath(); g.moveTo(px, py); g.quadraticCurveTo(px + 3, py - 22, px + 9, py - 34); g.stroke();
  g.strokeStyle = t.hedgeTop;
  g.lineWidth = 3.4;
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI * (0.08 + i * 0.2);
    g.beginPath();
    g.moveTo(px + 9, py - 34);
    g.quadraticCurveTo(px + 9 + Math.cos(a) * 15, py - 34 + Math.sin(a) * 13 - 5,
      px + 9 + Math.cos(a) * 24, py - 34 + Math.sin(a) * 17 + 4);
    g.stroke();
  }
  // island flowers dotted along the sand
  for (let i = 0; i < 7; i++) {
    g.fillStyle = t.flowers[i % t.flowers.length];
    g.beginPath();
    g.arc(x + 14 + i * (w - 28) / 6, y + h - 7 - (i % 3) * 3, 3, 0, Math.PI * 2);
    g.fill();
  }
  if (!unlocked) {
    g.fillStyle = alpha(t.mist, 0.42);
    g.fillRect(x, y, w, h);
  }
}

function drawTitle(g, world, view) {
  const { w, h, hoverId } = view;
  // soft dark bands so text/cards read over the rotating 3D island
  const top = g.createLinearGradient(0, 0, 0, h * 0.34);
  top.addColorStop(0, 'rgba(6,32,52,0.58)');
  top.addColorStop(1, 'rgba(6,32,52,0)');
  g.fillStyle = top;
  g.fillRect(0, 0, w, h * 0.34);
  const bot = g.createLinearGradient(0, h * 0.66, 0, h);
  bot.addColorStop(0, 'rgba(6,32,52,0)');
  bot.addColorStop(1, 'rgba(6,32,52,0.6)');
  g.fillStyle = bot;
  g.fillRect(0, h * 0.66, w, h * 0.34);

  // layered title with gold gradient
  g.font = `900 60px ${FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = 'rgba(58,32,0,0.85)';
  g.fillText('LIKA LIKU TEMBOK 3D', w / 2 + 3, 57);
  const titleGrad = g.createLinearGradient(0, 26, 0, 88);
  titleGrad.addColorStop(0, '#fff3b0');
  titleGrad.addColorStop(0.55, '#ffd93d');
  titleGrad.addColorStop(1, '#f59e0b');
  g.fillStyle = titleGrad;
  g.fillText('LIKA LIKU TEMBOK 3D', w / 2, 54);
  text(g, 'Labirin 10 pulau Nusantara — angkat kabutnya, isi petanya, temukan gerbang emas!',
    w / 2, 104, 21, '#eafcff', 'center', 600);

  // journey progress 1 -> 10
  const doneCount = LEVELS.filter((_, i) => world.best[String(i)]).length;
  const medalCount = LEVELS.filter((_, i) => world.best[String(i)]?.challenge).length;
  text(g, `Perjalananmu: ${doneCount}/10 pulau tuntas · ★ ${medalCount} medali tantangan`,
    w / 2, 134, 17, '#a7f3d0', 'center', 800);
  // progress dots
  const dotY = 160;
  const dotGap = 34;
  LEVELS.forEach((level, i) => {
    const cx = w / 2 + (i - 4.5) * dotGap;
    const best = world.best[String(i)];
    const unlocked = world.isUnlocked(i);
    g.beginPath(); g.arc(cx, dotY, 11, 0, Math.PI * 2);
    g.fillStyle = best ? level.theme.accent : unlocked ? 'rgba(255,255,255,0.85)' : 'rgba(20,30,52,0.75)';
    g.fill();
    g.strokeStyle = best ? '#fff3b0' : 'rgba(255,255,255,0.55)';
    g.lineWidth = 2;
    g.stroke();
    text(g, best?.challenge ? '★' : String(i + 1), cx, dotY + 0.5, 12,
      best ? '#4a2c00' : unlocked ? '#274b63' : 'rgba(255,255,255,0.65)', 'center', 900);
    if (i < LEVELS.length - 1) {
      g.strokeStyle = best ? 'rgba(255,217,61,0.8)' : 'rgba(255,255,255,0.3)';
      g.lineWidth = 3;
      g.beginPath(); g.moveTo(cx + 12, dotY); g.lineTo(cx + dotGap - 12, dotY); g.stroke();
    }
  });

  const buttons = buttonsFor(world, w, h);
  const nextIndex = LEVELS.findIndex((_, i) => world.isUnlocked(i) && !world.best[String(i)]);
  LEVELS.forEach((level, i) => {
    const b = buttons[i];
    const unlocked = world.isUnlocked(i);
    const isNext = i === nextIndex;
    const best = world.best[String(i)];
    const hover = hoverId === b.id && unlocked;
    const accent = level.theme.accent;
    g.save();
    if (hover) g.translate(0, -4);
    // drop shadow / hover glow
    rr(g, b.x, b.y + (hover ? 8 : 5), b.w, b.h, 16);
    g.fillStyle = hover ? 'rgba(255,180,0,0.4)' : 'rgba(0,0,0,0.35)';
    g.fill();
    // card body: warm wood for unlocked, cold slate for locked
    const body = g.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
    if (unlocked) {
      body.addColorStop(0, alpha(level.theme.wallDark, 0.97));
      body.addColorStop(0.58, alpha(level.theme.mist, 0.96));
      body.addColorStop(1, 'rgba(18,14,18,0.97)');
    } else {
      body.addColorStop(0, alpha(level.theme.mist, 0.95));
      body.addColorStop(1, 'rgba(14,16,26,0.95)');
    }
    rr(g, b.x, b.y, b.w, b.h, 16);
    g.fillStyle = body;
    g.fill();
    g.save();
    rr(g, b.x, b.y, b.w, b.h, 16);
    g.clip();
    const stripH = Math.round(b.h * 0.4);
    drawCardScene(g, level, b.x, b.y, b.w, stripH, unlocked);
    // accent rule under the scenery
    g.fillStyle = unlocked ? accent : 'rgba(255,255,255,0.22)';
    g.fillRect(b.x, b.y + stripH, b.w, 4);
    g.restore();
    if (isNext && !hover) {
      const pulse = 0.5 + 0.5 * Math.sin(world.time * 3.2);
      rr(g, b.x - 3 - pulse * 3, b.y - 3 - pulse * 3, b.w + 6 + pulse * 6, b.h + 6 + pulse * 6, 19);
      g.strokeStyle = `rgba(255,217,61,${0.35 + pulse * 0.45})`;
      g.lineWidth = 3;
      g.stroke();
    }
    rr(g, b.x, b.y, b.w, b.h, 16);
    g.strokeStyle = hover ? '#ffe066' : unlocked ? accent : 'rgba(255,255,255,0.28)';
    g.lineWidth = hover ? 3.5 : 2.2;
    g.stroke();

    // big level-number badge, top-left, in the island accent
    const badgeR = 19;
    const badgeX = b.x + 24;
    const badgeY = b.y + 24;
    g.beginPath(); g.arc(badgeX, badgeY + 2, badgeR, 0, Math.PI * 2);
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.fill();
    const badgeGrad = g.createLinearGradient(badgeX, badgeY - badgeR, badgeX, badgeY + badgeR);
    if (unlocked) {
      badgeGrad.addColorStop(0, '#fff3b0');
      badgeGrad.addColorStop(1, accent);
    } else {
      badgeGrad.addColorStop(0, '#5b6b8c');
      badgeGrad.addColorStop(1, '#33415e');
    }
    g.beginPath(); g.arc(badgeX, badgeY, badgeR, 0, Math.PI * 2);
    g.fillStyle = badgeGrad;
    g.fill();
    g.strokeStyle = unlocked ? '#7c4a03' : 'rgba(255,255,255,0.4)';
    g.lineWidth = 2;
    g.stroke();
    text(g, String(i + 1), badgeX, badgeY + 1, i === 9 ? 19 : 22,
      unlocked ? '#4a2c00' : 'rgba(255,255,255,0.75)', 'center', 900);
    // challenge medal, top-right
    if (best?.challenge) {
      g.beginPath(); g.arc(b.x + b.w - 22, b.y + 22, 15, 0, Math.PI * 2);
      g.fillStyle = '#16a34a';
      g.fill();
      g.strokeStyle = '#a7f3d0';
      g.lineWidth = 2;
      g.stroke();
      text(g, '★', b.x + b.w - 22, b.y + 23, 17, '#ffffff', 'center', 900);
    }

    const tx = b.x + b.w / 2;
    const bodyY = b.y + stripH;
    text(g, level.name, tx, bodyY + 24, 23,
      unlocked ? '#fff8e1' : 'rgba(255,255,255,0.6)', 'center', 900);
    text(g, level.tagline, tx, bodyY + 47, 13.5,
      unlocked ? 'rgba(255,248,225,0.78)' : 'rgba(255,255,255,0.42)', 'center', 600);
    // challenge chip
    const chipLabel = challengeShort(level);
    g.font = `800 14.5px ${FONT}`;
    const chipW = Math.min(b.w - 20, g.measureText(chipLabel).width + 30);
    rr(g, tx - chipW / 2, bodyY + 60, chipW, 26, 13);
    g.fillStyle = unlocked ? accent : 'rgba(255,255,255,0.14)';
    g.fill();
    text(g, chipLabel, tx, bodyY + 73.5, 14.5,
      unlocked ? '#3a2400' : 'rgba(255,255,255,0.5)', 'center', 800);
    // footer: maze size left, status right
    text(g, `${level.cols}×${level.rows}`, b.x + 14, b.y + b.h - 17, 13.5,
      unlocked ? 'rgba(255,248,225,0.65)' : 'rgba(255,255,255,0.4)', 'left', 700);
    if (!unlocked) {
      text(g, '🔒 Terkunci', b.x + b.w - 14, b.y + b.h - 17, 14,
        'rgba(255,255,255,0.55)', 'right', 800);
    } else if (best) {
      text(g, `⏱ ${formatTime(best.time)}`, b.x + b.w - 14, b.y + b.h - 17, 14.5,
        '#a7f3d0', 'right', 800);
    } else {
      text(g, '▶ Siap main', b.x + b.w - 14, b.y + b.h - 17, 14, accent, 'right', 800);
    }
    g.restore();
  });

  const startBtn = buttons[buttons.length - 1];
  text(g, 'WASD / panah jalan · Shift lari · seret mouse putar kamera · roda mouse zoom · R ulang · P jeda · M suara',
    w / 2, startBtn.y - 22, 15.5, 'rgba(234,252,255,0.9)', 'center', 600);
  button(g, startBtn, '▶  MULAI', hoverId === 'start', true);
}

function drawMinimap(g, world, x, y, size) {
  const { maze } = world;
  panel(g, x - 8, y - 30, size + 16, size + 66, 16, world.level.theme);
  text(g, `Peta ${world.exploredPercent}%`, x + size / 2, y - 14, 16, world.level.theme.accent, 'center', 800);
  const tw = size / maze.tileCols;
  const th = size / maze.tileRows;
  const cell = Math.min(tw, th);
  const ox = x + (size - cell * maze.tileCols) / 2;
  const oy = y + (size - cell * maze.tileRows) / 2;
  g.fillStyle = world.level.theme.mist;
  g.fillRect(ox, oy, cell * maze.tileCols, cell * maze.tileRows);
  for (let ty = 0; ty < maze.tileRows; ty++) {
    for (let tx = 0; tx < maze.tileCols; tx++) {
      const id = ty * maze.tileCols + tx;
      if (!world.explored[id] && world.fogEnabled) continue;
      const vis = world.visible[id] || !world.fogEnabled;
      if (maze.isSolid(tx, ty)) g.fillStyle = vis ? world.level.theme.wallLight : world.level.theme.wallDark;
      else g.fillStyle = vis ? world.level.theme.path : world.level.theme.pathDark;
      g.fillRect(ox + tx * cell, oy + ty * cell, Math.ceil(cell), Math.ceil(cell));
    }
  }
  // treasure dots (explored only)
  for (const coin of maze.coins) {
    if (coin.taken) continue;
    const id = (coin.y * 2 + 1) * maze.tileCols + (coin.x * 2 + 1);
    if (world.fogEnabled && !world.explored[id]) continue;
    g.fillStyle = '#ffd93d';
    g.beginPath();
    g.arc(ox + (coin.x * 2 + 1.5) * cell, oy + (coin.y * 2 + 1.5) * cell, Math.max(1.6, cell * 0.32), 0, Math.PI * 2);
    g.fill();
  }
  // gate star (always pinned)
  const exit = cellCentre(maze.exit);
  const pulse = 1 + Math.sin(world.time * 4) * 0.18;
  star(g, ox + exit.x * cell, oy + exit.y * cell, Math.max(6, cell * 1.15) * pulse, true);
  // player dot with heading tick
  const px = ox + world.player.x * cell;
  const py = oy + world.player.y * cell;
  g.strokeStyle = '#ffffff';
  g.lineWidth = 2.4;
  g.beginPath();
  g.moveTo(px, py);
  g.lineTo(px + Math.cos(world.player.heading) * cell * 1.5, py + Math.sin(world.player.heading) * cell * 1.5);
  g.stroke();
  g.fillStyle = '#ff7a1a';
  g.beginPath();
  g.arc(px, py, Math.max(3.4, cell * 0.62), 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#ffffff';
  g.lineWidth = 2;
  g.stroke();
  // explored progress bar
  const barY = y + size + 12;
  rr(g, x, barY, size, 10, 5);
  g.fillStyle = 'rgba(255,255,255,0.18)';
  g.fill();
  rr(g, x, barY, size * world.exploredPercent / 100, 10, 5);
  g.fillStyle = world.level.theme.accent;
  g.fill();
}

function drawPlayHud(g, world, view) {
  const { w, hoverId, camAngle } = view;
  panel(g, 14, 14, 330, 150, 18, world.level.theme);
  rr(g, 14, 14, 330, 7, 3);
  g.fillStyle = world.level.theme.accent;
  g.fill();
  text(g, `Level ${world.levelIndex + 1} — ${world.level.name}`, 32, 42, 23, world.level.theme.accent, 'left', 900);
  text(g, formatTime(world.runTime), 32, 76, 30, '#ffffff', 'left', 900);
  text(g, `${world.steps} langkah`, 196, 76, 18, '#eafcff', 'left', 700);
  text(g, `Koin ${world.coinsGot}/${world.maze.coins.length}`, 32, 112, 19, '#ffe066', 'left', 800);
  text(g, `Permata ${world.gemsGot}/${world.maze.gems.length}`, 128, 112, 17, '#a5f3fc', 'left', 800);
  text(g, `par ${formatTime(world.parTime)}`, 328, 112, 15, 'rgba(255,248,225,0.8)', 'right', 600);

  // live challenge chip
  const ch = world.challengeStatus(world.screen === 'win');
  const chipColors = { active: '#0ea5a4', done: '#16a34a', failed: '#b91c1c' };
  const chipIcons = { active: '◆', done: '★', failed: '✖' };
  panel(g, 14, 176, 330, 66, 14, world.level.theme);
  rr(g, 22, 184, 314, 50, 10);
  g.fillStyle = chipColors[ch.state];
  g.fill();
  text(g, `${chipIcons[ch.state]} Tantangan: ${ch.label}`, 36, 198, 16, '#ffffff', 'left', 800);
  text(g, ch.progress, 36, 220, 15, 'rgba(255,255,255,0.92)', 'left', 700);

  drawMinimap(g, world, w - 196, 44, 168);

  const labels = { pause: '⏸', restart: '↻', menu: '☰' };
  for (const b of buttonsFor(world, view.w, view.h)) {
    if (labels[b.id]) button(g, b, labels[b.id], hoverId === b.id);
  }

  // gate compass pill, top centre
  const exit = cellCentre(world.maze.exit);
  const dx = exit.x - world.player.x;
  const dy = exit.y - world.player.y;
  const dist = Math.hypot(dx, dy);
  const bearing = Math.atan2(dy, dx);
  const camForward = Math.atan2(-Math.cos(camAngle), -Math.sin(camAngle));
  const rel = bearing - camForward;
  const cx = w / 2;
  panel(g, cx - 92, 14, 184, 48, 24, world.level.theme);
  g.save();
  g.translate(cx - 58, 38);
  g.rotate(rel);
  g.beginPath();
  g.moveTo(0, -15);
  g.lineTo(9, 10);
  g.lineTo(0, 4);
  g.lineTo(-9, 10);
  g.closePath();
  g.fillStyle = world.level.theme.accent;
  g.fill();
  g.strokeStyle = world.level.theme.wallDark;
  g.lineWidth = 1.6;
  g.stroke();
  g.restore();
  text(g, `Gerbang ${Math.round(dist)}m`, cx + 22, 39, 18, world.level.theme.accent, 'center', 800);

  text(g, 'WASD jalan · Shift lari · seret = putar kamera · roda = zoom',
    w / 2, view.h - 20, 15, 'rgba(255,255,255,0.75)', 'center', 600);
}

function drawPause(g, world, view) {
  g.fillStyle = 'rgba(6,24,40,0.55)';
  g.fillRect(0, 0, view.w, view.h);
  panel(g, view.w / 2 - 190, view.h / 2 - 130, 380, 340, 22, world.level.theme);
  text(g, 'JEDA', view.w / 2, view.h / 2 - 78, 40, '#ffd93d', 'center', 900);
  text(g, `${world.level.name} · ${formatTime(world.runTime)} · ${world.steps} langkah`,
    view.w / 2, view.h / 2 - 34, 18, '#eafcff', 'center', 600);
  const labels = { resume: '▶ Lanjut', restart: '↻ Ulangi', menu: '☰ Menu' };
  for (const b of buttonsFor(world, view.w, view.h)) {
    button(g, b, labels[b.id], view.hoverId === b.id, b.id === 'resume');
  }
}

function drawWin(g, world, view) {
  const { w, h, hoverId } = view;
  panel(g, w / 2 - 300, h / 2 - 244, 600, 524, 26, world.level.theme);
  text(g, 'GERBANG DITEMUKAN!', w / 2, h / 2 - 198, 38, world.level.theme.accent, 'center', 900);
  text(g, `${world.level.name} · ${world.level.tagline}`, w / 2, h / 2 - 160, 19, '#eafcff', 'center', 600);
  for (let i = 0; i < 3; i++) {
    star(g, w / 2 + (i - 1) * 92, h / 2 - 104, 38, i < world.stars);
  }
  const ch = world.challengeStatus(true);
  const done = ch.state === 'done';
  rr(g, w / 2 - 250, h / 2 - 52, 500, 48, 14);
  g.fillStyle = done ? '#16a34a' : 'rgba(255,255,255,0.14)';
  g.fill();
  g.strokeStyle = done ? '#a7f3d0' : 'rgba(255,255,255,0.3)';
  g.lineWidth = 2;
  g.stroke();
  text(g, done ? `★ TANTANGAN TUNTAS! ${ch.label}` : `Tantangan: ${ch.label} (${ch.progress})`,
    w / 2, h / 2 - 27, 19, '#ffffff', 'center', 800);

  const stats = [
    ['Waktu', formatTime(world.runTime)],
    ['Langkah', String(world.steps)],
    ['Koin', `${world.coinsGot}/${world.maze.coins.length}`],
    ['Permata', `${world.gemsGot}/${world.maze.gems.length}`],
    ['Peta', `${world.exploredPercent}%`],
    ['Tabrakan', String(world.bumps)],
  ];
  stats.forEach(([label, value], i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const x = w / 2 - 250 + col * 172;
    const y = h / 2 + 12 + row * 60;
    rr(g, x, y, 158, 52, 12);
    g.fillStyle = 'rgba(255,255,255,0.10)';
    g.fill();
    text(g, label, x + 79, y + 16, 14, 'rgba(255,248,225,0.75)', 'center', 600);
    text(g, value, x + 79, y + 37, 21, '#ffffff', 'center', 900);
  });
  if (world.newBest) {
    text(g, '★ Rekor waktu baru!', w / 2, h / 2 + 140, 17, '#a7f3d0', 'center', 800);
  }
  const last = world.levelIndex >= LEVELS.length - 1;
  const labels = { next: '▶ Pulau Berikutnya', restart: '↻ Main Lagi', menu: last ? '🏆 Selesai!' : '☰ Menu' };
  for (const b of buttonsFor(world, w, h)) {
    const label = b.id === 'menu' && b.y > h / 2 + 190 ? '☰ Menu' : labels[b.id];
    button(g, b, label, hoverId === b.id, b.id === 'next' || (last && b.id === 'menu' && b.y < h / 2 + 190));
  }
}

export function drawHud(g, world, view) {
  g.clearRect(0, 0, view.w, view.h);
  // gentle vignette
  const vg = g.createRadialGradient(view.w / 2, view.h / 2, Math.min(view.w, view.h) * 0.55,
    view.w / 2, view.h / 2, Math.max(view.w, view.h) * 0.78);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(4,20,36,0.28)');
  g.fillStyle = vg;
  g.fillRect(0, 0, view.w, view.h);

  if (world.screen === 'title') {
    drawTitle(g, world, view);
    return;
  }
  drawPlayHud(g, world, view);
  // floating "+1" texts projected from the 3D world
  if (view.project) {
    for (const f of world.floaters) {
      const age = world.time - f.born;
      const pos = view.project(f.x, f.y, 1.7 + age * 0.9);
      if (pos.behind) continue;
      g.globalAlpha = Math.max(0, 1 - age / 1.1);
      text(g, f.text, pos.x, pos.y, 21, '#ffe066', 'center', 900);
      g.globalAlpha = 1;
    }
  }
  if (world.screen === 'pause') drawPause(g, world, view);
  if (world.screen === 'win') drawWin(g, world, view);
}
