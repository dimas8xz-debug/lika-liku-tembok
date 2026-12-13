// Lika Liku Tembok — entry point. Wires the canvas, keyboard and mouse to the world,
// runs the fixed-step simulation, draws every frame, and routes button clicks through
// the same layout the renderer draws. ?shot=start|play|win&seed=N stages a deterministic
// screenshot scene instead of live play.

import { LEVELS, STEP } from './config.js';
import { buttonsFor, draw } from './render.js';
import { stageShot } from './shots.js';
import { initSound, playCue, toggleMute } from './sound.js';
import { SCREEN_PAUSE, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN, World, formatTime } from './world.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

const params = new URLSearchParams(location.search);
const seedParam = params.get('seed');
const world = new World(seedParam === null ? null : Number(seedParam) || 1);
const shot = params.get('shot');
if (shot) stageShot(shot, world);

let viewW = 0;
let viewH = 0;
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  viewW = window.innerWidth;
  viewH = window.innerHeight;
  canvas.width = Math.round(viewW * dpr);
  canvas.height = Math.round(viewH * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

const keys = new Set();
const mouse = { x: 0, y: 0, down: false, hoverId: null };

function currentInput() {
  let x = 0;
  let y = 0;
  if (keys.has('arrowleft') || keys.has('a')) x -= 1;
  if (keys.has('arrowright') || keys.has('d')) x += 1;
  if (keys.has('arrowup') || keys.has('w')) y -= 1;
  if (keys.has('arrowdown') || keys.has('s')) y += 1;
  if (x === 0 && y === 0 && mouse.down && world.screen === SCREEN_PLAY) {
    // Hold the mouse to steer: walk toward the pointer.
    const dx = mouse.x - viewW / 2;
    const dy = mouse.y - viewH / 2;
    const mag = Math.hypot(dx, dy);
    if (mag > 26) {
      x = dx / mag;
      y = dy / mag;
    }
  }
  return { x, y, sprint: keys.has('shift'), silent: false };
}

function firstUnfinishedLevel() {
  for (let i = 0; i < LEVELS.length; i++) {
    if (!world.best[String(i)]) return i;
  }
  return 0;
}

function activate(id) {
  initSound();
  playCue('click');
  if (id === 'start') world.startLevel(firstUnfinishedLevel());
  else if (id.startsWith('level-')) world.startLevel(Number(id.slice(6)));
  else if (id === 'pause' && world.screen === SCREEN_PLAY) world.screen = SCREEN_PAUSE;
  else if (id === 'resume' && world.screen === SCREEN_PAUSE) world.screen = SCREEN_PLAY;
  else if (id === 'restart') world.startLevel(world.levelIndex);
  else if (id === 'next') world.startLevel(Math.min(LEVELS.length - 1, world.levelIndex + 1));
  else if (id === 'menu') world.toTitle();
  updateStatus();
}

function buttonAt(x, y) {
  const buttons = buttonsFor(world, viewW, viewH);
  for (let i = buttons.length - 1; i >= 0; i--) {
    const b = buttons[i];
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b;
  }
  return null;
}

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
  initSound();
  if (key === 'shift') keys.add('shift');
  else keys.add(key);

  if (key === 'm') {
    status.textContent = toggleMute() ? 'Suara mati.' : 'Suara menyala.';
  } else if (key === 'p' || key === 'escape') {
    if (world.screen === SCREEN_PLAY) activate('pause');
    else if (world.screen === SCREEN_PAUSE) activate('resume');
  } else if (key === 'r' && (world.screen === SCREEN_PLAY || world.screen === SCREEN_PAUSE || world.screen === SCREEN_WIN)) {
    activate('restart');
  } else if (key === 'enter' || key === ' ') {
    if (world.screen === SCREEN_TITLE) activate('start');
    else if (world.screen === SCREEN_WIN) activate(world.levelIndex >= LEVELS.length - 1 ? 'menu' : 'next');
    else if (world.screen === SCREEN_PAUSE) activate('resume');
  }
});
window.addEventListener('keyup', (event) => {
  keys.delete(event.key.toLowerCase());
  if (event.key === 'Shift') keys.delete('shift');
});
window.addEventListener('blur', () => keys.clear());

canvas.addEventListener('pointermove', (event) => {
  mouse.x = event.clientX;
  mouse.y = event.clientY;
  const button = buttonAt(mouse.x, mouse.y);
  mouse.hoverId = button ? button.id : null;
  canvas.style.cursor = button ? 'pointer' : 'default';
});
canvas.addEventListener('pointerdown', (event) => {
  initSound();
  mouse.x = event.clientX;
  mouse.y = event.clientY;
  mouse.down = true;
  const button = buttonAt(mouse.x, mouse.y);
  if (button) {
    activate(button.id);
    mouse.down = false;
  }
});
window.addEventListener('pointerup', () => {
  mouse.down = false;
});

let lastStatus = '';
function updateStatus() {
  let message = '';
  if (world.screen === SCREEN_TITLE) {
    message = 'Lika Liku Tembok. Pilih pulau, atau tekan Enter untuk mulai bermain.';
  } else if (world.screen === SCREEN_PLAY) {
    message = `Level ${world.levelIndex + 1} ${world.level.name}. Waktu ${formatTime(world.runTime)}, ${world.steps} langkah, peta ${world.exploredPercent}% terjelajah.`;
  } else if (world.screen === SCREEN_WIN) {
    message = `Gerbang ditemukan di ${world.level.name}! Waktu ${formatTime(world.runTime)}, ${world.steps} langkah.`;
  } else if (world.screen === SCREEN_PAUSE) {
    message = 'Jeda.';
  }
  if (message !== lastStatus) {
    lastStatus = message;
    status.textContent = message;
  }
}

let accumulator = 0;
let lastFrame = performance.now();
let statusTimer = 0;

// Juice: trauma-based screen shake (shake = trauma^2, decays in real time so it settles
// even during hit-stop) and a brief hit-stop freeze on the win. Visual only — the
// simulation and collision never feel either.
let trauma = 0;
let shakeT = 0;
let timeScale = 1;
let hitStopUntil = 0;
function addTrauma(amount) {
  trauma = Math.min(1, trauma + amount);
}
function hitStop(durationMs) {
  timeScale = 0.05;
  hitStopUntil = performance.now() + durationMs;
}
function frame(now) {
  requestAnimationFrame(frame);
  let elapsed = (now - lastFrame) / 1000;
  lastFrame = now;
  if (elapsed > 0.25) elapsed = 0.25;
  if (!shot) {
    if (timeScale < 1 && now >= hitStopUntil) timeScale = 1;
    accumulator += elapsed * timeScale;
    const input = currentInput();
    while (accumulator >= STEP) {
      world.step(STEP, input);
      accumulator -= STEP;
    }
    for (const cue of world.events.splice(0)) {
      playCue(cue);
      if (cue === 'bump') addTrauma(0.3);
      else if (cue === 'win') {
        addTrauma(0.8);
        hitStop(120);
      } else if (cue === 'gem') addTrauma(0.12);
    }
    statusTimer += elapsed;
    if (statusTimer > 1) {
      statusTimer = 0;
      updateStatus();
    }
  }
  trauma = Math.max(0, trauma - 1.2 * elapsed);
  shakeT += elapsed * 30;
  const shake = trauma * trauma;
  draw(ctx, world, {
    w: viewW,
    h: viewH,
    hoverId: mouse.hoverId,
    shakeX: 13 * shake * Math.sin(shakeT * 1.7),
    shakeY: 9 * shake * Math.sin(shakeT * 2.3),
  });
}
updateStatus();
requestAnimationFrame(frame);
