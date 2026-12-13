// Game state and simulation for Lika Liku Tembok. The world owns the current island maze,
// the explorer, the fog (explored memory plus the lit circle around the player), the run
// clock, the step counter and the treasure tally. Rendering reads this state; input feeds
// it one fixed step at a time. Screens: title, play, pause, win.

import { LEVELS, PLAYER_RADIUS, SPRINT_SPEED, VIEW_RADIUS, WALK_SPEED } from './config.js';
import { cellCentre, findPath, generateMaze } from './maze.js';
import { makeRng } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSE = 'pause';
export const SCREEN_WIN = 'win';

const BEST_KEY = 'lika-liku-tembok-best-v1';

export function loadBest() {
  try {
    return JSON.parse(localStorage.getItem(BEST_KEY) || '{}');
  } catch {
    return {};
  }
}

function saveBest(best) {
  try {
    localStorage.setItem(BEST_KEY, JSON.stringify(best));
  } catch {
    // Private mode or file:// without storage: best times simply do not persist.
  }
}

export class World {
  constructor(seedBase = null) {
    this.seedBase = seedBase;
    this.best = loadBest();
    this.screen = SCREEN_TITLE;
    this.levelIndex = 0;
    this.time = 0; // wall-clock animation time, always advancing
    this.events = []; // sound cues queued for main.js: 'coin' | 'gem' | 'win' | 'bump' | 'step'
    this.loadLevel(2); // a handsome mid-size island behind the title screen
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
      x: start.x,
      y: start.y,
      vx: 0,
      vy: 0,
      facing: 1, // 1 right, -1 left
      walkCycle: 0,
      moving: false,
      cellX: this.maze.start.x,
      cellY: this.maze.start.y,
    };
    this.camera = { x: start.x, y: start.y };
    this.runTime = 0;
    this.started = false; // the clock starts on the first step
    this.steps = 0;
    this.coinsGot = 0;
    this.gemsGot = 0;
    this.explored = new Uint8Array(this.maze.tileCols * this.maze.tileRows);
    this.revealAt = new Float32Array(this.maze.tileCols * this.maze.tileRows).fill(-10);
    this.visible = new Uint8Array(this.maze.tileCols * this.maze.tileRows);
    this.exploredCount = 0;
    this.fogEnabled = true;
    this.particles = [];
    this.floaters = []; // rising "+1" texts
    this.winAt = 0;
    this.newBest = false;
    this.bumpCooldown = 0;
    this.stepSoundAt = 0;
    this.autoPath = null;
    this.autoIndex = 0;
    this.updateFog(true);
    this.snapCamera();
  }

  startLevel(levelIndex) {
    this.loadLevel(levelIndex);
    this.screen = SCREEN_PLAY;
  }

  toTitle() {
    this.loadLevel(2);
    this.screen = SCREEN_TITLE;
    this.fogEnabled = false;
  }

  get parTime() {
    // A brisk clean run along the solution, with room for a couple of wrong turns.
    return this.maze.solutionSteps / 2.6;
  }

  get stars() {
    if (this.runTime <= this.parTime) return 3;
    if (this.runTime <= this.parTime * 1.9) return 2;
    return 1;
  }

  get exploredPercent() {
    const total = this.maze.tileCols * this.maze.tileRows;
    return Math.round((this.exploredCount / total) * 100);
  }

  /**
   * One fixed step. `input` is {x, y} in [-1, 1] plus sprint; the world slides the
   * explorer along hedges, counts steps and treasure, lifts the fog and watches the gate.
   */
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
    // Ease velocity so starts and stops feel alive, never floaty.
    const blend = 1 - Math.exp(-dt * 14);
    p.vx += (wantX - p.vx) * blend;
    p.vy += (wantY - p.vy) * blend;

    const beforeX = p.x;
    const beforeY = p.y;
    this.moveAxis(p.vx * dt, 0);
    this.moveAxis(0, p.vy * dt);
    const moved = Math.hypot(p.x - beforeX, p.y - beforeY);
    p.moving = moved > dt * 0.4;
    if (p.moving) {
      p.walkCycle += moved * 2.6;
      if (Math.abs(p.vx) > 0.4) p.facing = p.vx > 0 ? 1 : -1;
      if (this.time - this.stepSoundAt > 0.24 && !input.silent) {
        this.stepSoundAt = this.time;
        this.events.push('step');
      }
    } else if (mag > 0.01 && this.time > this.bumpCooldown && !input.silent) {
      this.bumpCooldown = this.time + 0.35;
      this.events.push('bump');
      // Dust kicked off the hedge face the explorer just walked into.
      this.burst(p.x + Math.sign(wantX || p.facing) * 0.3, p.y + 0.25, '#d9bc76', 9);
    }

    if (this.started) this.runTime += dt;

    // Steps are counted in maze cells, the unit the run is judged by.
    const cellX = Math.floor((p.x - 0.5) / 2);
    const cellY = Math.floor((p.y - 0.5) / 2);
    if ((cellX !== p.cellX || cellY !== p.cellY) && cellX >= 0 && cellY >= 0 && cellX < this.maze.cols && cellY < this.maze.rows) {
      if (Math.abs(cellX - p.cellX) + Math.abs(cellY - p.cellY) === 1) this.steps++;
      p.cellX = cellX;
      p.cellY = cellY;
    }

    this.collectTreasure();
    this.updateFog(false);
    this.followCamera(dt);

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
        // Closest point of the solid tile to the player's centre.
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
        this.burst(c.x, c.y, kind === 'coin' ? '#ffd93d' : '#67e8f9', kind === 'coin' ? 10 : 18);
        this.floaters.push({ x: c.x, y: c.y - 0.4, text: kind === 'coin' ? '+1 Koin' : '+1 Permata', born: this.time });
      }
    };
    grab(this.maze.coins, 'coin');
    grab(this.maze.gems, 'gem');
  }

  /**
   * Fog of war: tiles inside the view radius with a clear line of sight are lit; every
   * tile ever lit stays on the map as dim memory. This is the map filling as you go.
   */
  updateFog(force) {
    if (!this.fogEnabled) return;
    const p = this.player;
    const key = `${Math.floor(p.x * 2)},${Math.floor(p.y * 2)}`;
    if (!force && key === this.fogKey) return;
    this.fogKey = key;
    const { tileCols, tileRows } = this.maze;
    this.visible.fill(0);
    const radius = VIEW_RADIUS;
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
          this.revealAt[id] = this.time;
        }
      }
    }
    // Hedge faces bordering lit tiles are seen too, so corridors read as walls, not voids.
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
        this.revealAt[id] = this.time;
      }
    }
  }

  lineOfSight(x0, y0, x1, y1) {
    const dist = Math.hypot(x1 - x0, y1 - y0);
    const samples = Math.max(2, Math.ceil(dist / 0.32));
    for (let i = 1; i < samples; i++) {
      const t = i / samples;
      const x = x0 + (x1 - x0) * t;
      const y = y0 + (y1 - y0) * t;
      // The last stretch may enter the target tile itself (a hedge face you can see).
      if (t > 0.86) break;
      if (this.maze.isSolid(Math.floor(x), Math.floor(y))) return false;
    }
    return true;
  }

  snapCamera() {
    this.camera.x = this.player.x;
    this.camera.y = this.player.y;
  }

  followCamera(dt) {
    const blend = 1 - Math.exp(-dt * 5.5);
    this.camera.x += (this.player.x - this.camera.x) * blend;
    this.camera.y += (this.player.y - this.camera.y) * blend;
  }

  burst(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.2 + Math.random() * 2.6;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1.4,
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
        x: this.player.x + (Math.random() - 0.5) * 16,
        y: this.player.y - 6 - Math.random() * 5,
        vx: (Math.random() - 0.5) * 1.6,
        vy: 1.6 + Math.random() * 2.2,
        born: this.time,
        life: 2.6 + Math.random() * 1.6,
        color: colors[i % colors.length],
        size: 0.07 + Math.random() * 0.08,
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
      if (!pt.confetti) pt.vy += 5.5 * dt;
      else pt.spin += dt * 6;
    }
    this.floaters = this.floaters.filter((f) => this.time - f.born < 1.1);
  }

  win() {
    if (this.screen !== SCREEN_PLAY) return;
    this.screen = SCREEN_WIN;
    this.winAt = this.time;
    this.events.push('win');
    this.confetti();
    const key = String(this.levelIndex);
    const previous = this.best[key];
    this.newBest = !previous || this.runTime < previous.time;
    if (this.newBest) {
      this.best[key] = { time: this.runTime, steps: this.steps, coins: this.coinsGot, gems: this.gemsGot };
      saveBest(this.best);
    }
  }

  /** Steering input that walks the solution path — used to stage screenshots honestly. */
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
