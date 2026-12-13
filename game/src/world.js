// Game state and simulation. The world owns the island maze, the explorer, the fog
// (explored memory + lit circle), the run clock, steps and treasure. Rendering (3D
// scene + 2D HUD overlay) only reads this state; input feeds fixed steps.
// Screens: title, play, pause, win. localStorage key matches the 2D edition so
// progress carries over.

import { FOG_VIEW_RADIUS, LEVELS, PLAYER_RADIUS, SPRINT_SPEED, VIEW_RADIUS, WALK_SPEED } from './config.js';
import { cellCentre, findPath, generateMaze } from './maze.js';
import { makeRng } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSE = 'pause';
export const SCREEN_WIN = 'win';

const BEST_KEY = 'lika-liku-tembok-best-v1';

export function loadBest() {
  try {
    const parsed = JSON.parse(localStorage.getItem(BEST_KEY) || '{}');
    if (parsed && typeof parsed === 'object' && parsed._v !== 2) {
      const remap = { 0: 0, 1: 2, 2: 4, 3: 6, 4: 9 };
      const migrated = { _v: 2 };
      for (const [from, to] of Object.entries(remap)) {
        if (parsed[from]) migrated[String(to)] = parsed[from];
      }
      return migrated;
    }
    return parsed && typeof parsed === 'object' ? parsed : { _v: 2 };
  } catch {
    return { _v: 2 };
  }
}

function saveBest(best) {
  try { localStorage.setItem(BEST_KEY, JSON.stringify(best)); } catch { /* private mode */ }
}

export class World {
  constructor(seedBase = null) {
    this.seedBase = seedBase;
    this.best = loadBest();
    this.screen = SCREEN_TITLE;
    this.levelIndex = 0;
    this.time = 0;
    this.events = [];
    this.loadLevel(4); // handsome mid-size island behind the title
    this.screen = SCREEN_TITLE;
    this.fogEnabled = false;
  }

  seedFor(levelIndex) {
    if (this.seedBase !== null) return this.seedBase * 1000 + levelIndex * 77 + 13;
    return (Date.now() % 2147483647) + levelIndex * 7919;
  }

  loadLevel(levelIndex) {
    this.levelIndex = levelIndex;
    const level = LEVELS[levelIndex];
    this.level = level;
    this.maze = generateMaze(level.cols, level.rows, makeRng(this.seedFor(levelIndex)), level.coins, level.gems);
    const start = cellCentre(this.maze.start);
    this.player = {
      x: start.x, y: start.y, vx: 0, vy: 0,
      heading: -Math.PI / 2, // facing north (toward -y) at spawn
      walkCycle: 0, moving: false, speedNow: 0,
      cellX: this.maze.start.x, cellY: this.maze.start.y,
    };
    this.runTime = 0;
    this.started = false;
    this.steps = 0;
    this.bumps = 0;
    this.viewRadius = level.challenge.type === 'fog' ? FOG_VIEW_RADIUS : VIEW_RADIUS;
    this.challengeDone = false;
    this.coinsGot = 0;
    this.gemsGot = 0;
    this.explored = new Uint8Array(this.maze.tileCols * this.maze.tileRows);
    this.visible = new Uint8Array(this.maze.tileCols * this.maze.tileRows);
    this.exploredCount = 0;
    this.fogEnabled = true;
    this.fogKey = '';
    this.particles = [];
    this.floaters = [];
    this.winAt = 0;
    this.newBest = false;
    this.bumpCooldown = 0;
    this.stepSoundAt = 0;
    this.autoPath = null;
    this.autoIndex = 0;
    this.updateFog(true);
  }

  startLevel(levelIndex) {
    this.loadLevel(levelIndex);
    this.screen = SCREEN_PLAY;
  }

  toTitle() {
    this.loadLevel(4);
    this.screen = SCREEN_TITLE;
    this.fogEnabled = false;
  }

  get parTime() { return this.maze.solutionSteps / 2.6; }

  get stars() {
    if (this.runTime <= this.parTime) return 3;
    if (this.runTime <= this.parTime * 1.9) return 2;
    return 1;
  }

  get exploredPercent() {
    const total = this.maze.tileCols * this.maze.tileRows;
    return Math.round((this.exploredCount / total) * 100);
  }

  isUnlocked(levelIndex) {
    return levelIndex === 0 || Boolean(this.best[String(levelIndex - 1)]);
  }

  challengeStatus(finished = false) {
    const ch = this.level.challenge;
    const base = { type: ch.type, state: 'active' };
    switch (ch.type) {
      case 'time': {
        const target = this.parTime * ch.factor;
        return { ...base, label: `Selesai ≤ ${formatTime(target)}`,
          progress: `${formatTime(this.runTime)} / ${formatTime(target)}`,
          state: this.runTime > target ? 'failed' : finished ? 'done' : 'active' };
      }
      case 'coins': {
        const total = this.maze.coins.length;
        return { ...base, label: 'Kumpulkan semua koin', progress: `Koin ${this.coinsGot}/${total}`,
          state: this.coinsGot >= total ? 'done' : finished ? 'failed' : 'active' };
      }
      case 'gems': {
        const total = this.maze.gems.length;
        return { ...base, label: 'Kumpulkan semua permata', progress: `Permata ${this.gemsGot}/${total}`,
          state: this.gemsGot >= total ? 'done' : finished ? 'failed' : 'active' };
      }
      case 'steps': {
        const target = Math.round(this.maze.solutionSteps * ch.factor);
        return { ...base, label: `Langkah ≤ ${target}`, progress: `Langkah ${this.steps}/${target}`,
          state: this.steps > target ? 'failed' : finished ? 'done' : 'active' };
      }
      case 'explore': {
        const pct = this.exploredPercent;
        return { ...base, label: `Jelajahi peta ≥ ${ch.percent}%`, progress: `Peta ${pct}%/${ch.percent}%`,
          state: pct >= ch.percent ? 'done' : finished ? 'failed' : 'active' };
      }
      case 'bumps': {
        return { ...base, label: `Tabrakan ≤ ${ch.max}`, progress: `Tabrakan ${this.bumps}/${ch.max}`,
          state: this.bumps > ch.max ? 'failed' : finished ? 'done' : 'active' };
      }
      case 'fog': {
        return { ...base, label: 'Selesai dalam kabut pekat',
          progress: finished ? 'Kabut ditembus!' : 'Kabut pekat aktif',
          state: finished ? 'done' : 'active' };
      }
      case 'combo': {
        const coinTarget = Math.ceil(this.maze.coins.length * ch.coinFrac);
        const target = this.parTime * ch.factor;
        const coinsOk = this.coinsGot >= coinTarget;
        const timeOk = this.runTime <= target;
        return { ...base, label: `Koin ${coinTarget} + waktu ≤ ${formatTime(target)}`,
          progress: `Koin ${this.coinsGot}/${coinTarget} · ${formatTime(this.runTime)}/${formatTime(target)}`,
          state: !timeOk ? 'failed' : finished ? (coinsOk ? 'done' : 'failed') : 'active' };
      }
      default:
        return { ...base, label: '', progress: '' };
    }
  }

  step(dt, input) {
    this.time += dt;
    this.updateParticles(dt);
    if (this.screen !== SCREEN_PLAY) return;

    const p = this.player;
    const mag = Math.hypot(input.x, input.y);
    const speed = input.sprint ? SPRINT_SPEED : WALK_SPEED;
    let wantX = 0;
    let wantY = 0;
    if (mag > 0.01) {
      const scale = Math.min(1, mag) / mag;
      wantX = input.x * scale * speed;
      wantY = input.y * scale * speed;
      if (!this.started) this.started = true;
    }
    const blend = 1 - Math.exp(-dt * 14);
    p.vx += (wantX - p.vx) * blend;
    p.vy += (wantY - p.vy) * blend;

    const beforeX = p.x;
    const beforeY = p.y;
    this.moveAxis(p.vx * dt, 0);
    this.moveAxis(0, p.vy * dt);
    const moved = Math.hypot(p.x - beforeX, p.y - beforeY);
    p.moving = moved > dt * 0.4;
    p.speedNow = dt > 0 ? moved / dt : 0;
    if (p.moving) {
      p.walkCycle += moved * 2.6;
      // Heading eases toward travel direction (shortest arc).
      const target = Math.atan2(p.y - beforeY, p.x - beforeX);
      let diff = target - p.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      p.heading += diff * Math.min(1, dt * 14);
      if (this.time - this.stepSoundAt > 0.24 && !input.silent) {
        this.stepSoundAt = this.time;
        this.events.push('step');
      }
    } else if (mag > 0.01 && this.time > this.bumpCooldown && !input.silent) {
      this.bumpCooldown = this.time + 0.35;
      this.bumps++;
      this.events.push('bump');
      this.burst(p.x + Math.cos(p.heading) * 0.35, p.y + Math.sin(p.heading) * 0.35, '#d9bc76', 9);
    }

    if (this.started) this.runTime += dt;

    const cellX = Math.floor((p.x - 0.5) / 2);
    const cellY = Math.floor((p.y - 0.5) / 2);
    if ((cellX !== p.cellX || cellY !== p.cellY) && cellX >= 0 && cellY >= 0 && cellX < this.maze.cols && cellY < this.maze.rows) {
      if (Math.abs(cellX - p.cellX) + Math.abs(cellY - p.cellY) === 1) this.steps++;
      p.cellX = cellX;
      p.cellY = cellY;
    }

    this.collectTreasure();
    this.updateFog(false);

    const exit = cellCentre(this.maze.exit);
    if (Math.hypot(p.x - exit.x, p.y - exit.y) < 0.62) this.win();
  }

  moveAxis(dx, dy) {
    const p = this.player;
    if (dx === 0 && dy === 0) return;
    p.x += dx;
    p.y += dy;
    const r = PLAYER_RADIUS;
    const minTx = Math.floor(p.x - r);
    const maxTx = Math.floor(p.x + r);
    const minTy = Math.floor(p.y - r);
    const maxTy = Math.floor(p.y + r);
    for (let ty = minTy; ty <= maxTy; ty++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        if (!this.maze.isSolid(tx, ty)) continue;
        const cx = Math.max(tx, Math.min(p.x, tx + 1));
        const cy = Math.max(ty, Math.min(p.y, ty + 1));
        const ox = p.x - cx;
        const oy = p.y - cy;
        const d2 = ox * ox + oy * oy;
        if (d2 >= r * r) continue;
        if (d2 > 1e-9) {
          const d = Math.sqrt(d2);
          p.x = cx + (ox / d) * r;
          p.y = cy + (oy / d) * r;
        } else if (dx !== 0) {
          p.x = dx > 0 ? tx - r : tx + 1 + r;
        } else {
          p.y = dy > 0 ? ty - r : ty + 1 + r;
        }
      }
    }
  }

  collectTreasure() {
    const p = this.player;
    const grab = (list, kind) => {
      for (const item of list) {
        if (item.taken) continue;
        const c = cellCentre(item);
        if (Math.hypot(p.x - c.x, p.y - c.y) > 0.72) continue;
        item.taken = true;
        if (kind === 'coin') this.coinsGot++;
        else this.gemsGot++;
        this.events.push(kind);
        this.burst(c.x, c.y, kind === 'coin' ? '#ffd93d' : '#67e8f9', kind === 'coin' ? 12 : 20);
        this.floaters.push({ x: c.x, y: c.y - 0.4, text: kind === 'coin' ? '+1 Koin' : '+1 Permata', born: this.time });
      }
    };
    grab(this.maze.coins, 'coin');
    grab(this.maze.gems, 'gem');
  }

  updateFog(force) {
    if (!this.fogEnabled) return;
    const p = this.player;
    const key = `${Math.floor(p.x * 2)},${Math.floor(p.y * 2)}`;
    if (!force && key === this.fogKey) return;
    this.fogKey = key;
    const { tileCols, tileRows } = this.maze;
    this.visible.fill(0);
    const radius = this.viewRadius;
    const minTx = Math.max(0, Math.floor(p.x - radius));
    const maxTx = Math.min(tileCols - 1, Math.ceil(p.x + radius));
    const minTy = Math.max(0, Math.floor(p.y - radius));
    const maxTy = Math.min(tileRows - 1, Math.ceil(p.y + radius));
    for (let ty = minTy; ty <= maxTy; ty++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        const cx = tx + 0.5;
        const cy = ty + 0.5;
        const dist = Math.hypot(cx - p.x, cy - p.y);
        if (dist > radius) continue;
        if (dist > 3.4 && !this.lineOfSight(p.x, p.y, cx, cy)) continue;
        const id = ty * tileCols + tx;
        this.visible[id] = 1;
        if (!this.explored[id]) {
          this.explored[id] = 1;
          this.exploredCount++;
        }
      }
    }
    const faces = [];
    for (let ty = minTy; ty <= maxTy; ty++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        const id = ty * tileCols + tx;
        if (this.visible[id] || !this.maze.isSolid(tx, ty)) continue;
        const lit =
          (tx > 0 && this.visible[id - 1]) ||
          (tx < tileCols - 1 && this.visible[id + 1]) ||
          (ty > 0 && this.visible[id - tileCols]) ||
          (ty < tileRows - 1 && this.visible[id + tileCols]);
        if (lit) faces.push(id);
      }
    }
    for (const id of faces) {
      this.visible[id] = 1;
      if (!this.explored[id]) {
        this.explored[id] = 1;
        this.exploredCount++;
      }
    }
  }

  lineOfSight(x0, y0, x1, y1) {
    const dist = Math.hypot(x1 - x0, y1 - y0);
    const samples = Math.max(2, Math.ceil(dist / 0.32));
    for (let i = 1; i < samples; i++) {
      const t = i / samples;
      if (t > 0.86) break;
      const x = x0 + (x1 - x0) * t;
      const y = y0 + (y1 - y0) * t;
      if (this.maze.isSolid(Math.floor(x), Math.floor(y))) return false;
    }
    return true;
  }

  burst(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.2 + Math.random() * 2.6;
      this.particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1.4,
        vz: 1.5 + Math.random() * 2.2,
        z: 0.5,
        born: this.time,
        life: 0.55 + Math.random() * 0.4,
        color,
        size: 0.05 + Math.random() * 0.07,
      });
    }
  }

  confetti() {
    const colors = ['#ffd93d', '#ff6b9d', '#34d399', '#38bdf8', '#fb923c', '#a78bfa'];
    for (let i = 0; i < 160; i++) {
      this.particles.push({
        x: this.player.x + (Math.random() - 0.5) * 14,
        y: this.player.y + (Math.random() - 0.5) * 14,
        vx: (Math.random() - 0.5) * 1.2,
        vy: (Math.random() - 0.5) * 1.2,
        vz: -0.6 - Math.random() * 1.2,
        z: 4 + Math.random() * 4,
        born: this.time,
        life: 2.6 + Math.random() * 1.6,
        color: colors[i % colors.length],
        size: 0.08 + Math.random() * 0.09,
        confetti: true,
        spin: Math.random() * Math.PI * 2,
      });
    }
  }

  updateParticles(dt) {
    this.particles = this.particles.filter((pt) => this.time - pt.born < pt.life);
    for (const pt of this.particles) {
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      if (!pt.confetti) pt.vz -= 6.5 * dt;
      pt.z = Math.max(0.05, (pt.z ?? 0.5) + (pt.vz ?? 0) * dt);
      if (pt.confetti) pt.spin += dt * 6;
    }
    this.floaters = this.floaters.filter((f) => this.time - f.born < 1.1);
  }

  win() {
    if (this.screen !== SCREEN_PLAY) return;
    this.screen = SCREEN_WIN;
    this.winAt = this.time;
    this.events.push('win');
    this.confetti();
    this.challengeDone = this.challengeStatus(true).state === 'done';
    const key = String(this.levelIndex);
    const previous = this.best[key];
    this.newBest = !previous || this.runTime < previous.time;
    const challenge = Boolean(previous?.challenge) || this.challengeDone;
    if (this.newBest) {
      this.best[key] = { time: this.runTime, steps: this.steps, coins: this.coinsGot, gems: this.gemsGot, challenge };
    } else if (challenge && !previous.challenge) {
      this.best[key] = { ...previous, challenge: true };
    }
    this.best._v = 2;
    saveBest(this.best);
  }

  autopilotInput() {
    if (!this.autoPath) {
      this.autoPath = findPath(this.maze, { x: this.player.cellX, y: this.player.cellY }, this.maze.exit)
        .map((cell) => cellCentre(cell));
      this.autoIndex = 0;
    }
    while (this.autoIndex < this.autoPath.length) {
      const target = this.autoPath[this.autoIndex];
      const dx = target.x - this.player.x;
      const dy = target.y - this.player.y;
      if (Math.hypot(dx, dy) > 0.34) {
        const mag = Math.hypot(dx, dy);
        return { x: dx / mag, y: dy / mag, sprint: true, silent: true };
      }
      this.autoIndex++;
    }
    return { x: 0, y: 0, sprint: false, silent: true };
  }
}

export function formatTime(seconds) {
  const total = Math.max(0, seconds);
  const minutes = Math.floor(total / 60);
  const secs = Math.floor(total % 60);
  const tenths = Math.floor((total * 10) % 10);
  return `${minutes}:${String(secs).padStart(2, '0')}.${tenths}`;
}
