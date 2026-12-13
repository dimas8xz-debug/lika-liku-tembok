// Lika Liku Tembok 3D — entry point. Wires keyboard/mouse to the world, runs the
// fixed-step simulation, renders the Three.js scene with the 2D HUD overlay above it.
// WASD is camera-relative; drag orbits the camera, wheel zooms.
// ?shot=start|play|win&seed=N stages a deterministic screenshot scene.

import { LEVELS, STEP } from './config.js';
import { buttonsFor, drawHud } from './hud.js';
import { Scene3D } from './render3d.js';
import { stageShot } from './shots.js';
import { initSound, playCue, toggleMute } from './sound.js';
import { SCREEN_PAUSE, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN, World, formatTime } from './world.js';

const glCanvas = document.getElementById('gl');
const hudCanvas = document.getElementById('hud');
const hud = hudCanvas.getContext('2d');
const status = document.getElementById('status');

const params = new URLSearchParams(location.search);
const seedParam = params.get('seed');
const world = new World(seedParam === null ? null : Number(seedParam) || 1);
const shot = params.get('shot');
if (shot) stageShot(shot, world);

const scene = new Scene3D(glCanvas);
scene.shotMode = shot;
if (shot === 'play' || shot === 'win') {
  // Front three-quarter view so the explorer's face and scarf read in the frame.
  scene.camAngle = -world.player.heading + 0.9;
  scene.camPitch = shot === 'win' ? 0.78 : 0.68;
  scene.camDist = shot === 'win' ? 11 : 8.0;
}

let viewW = 0;
let viewH = 0;
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  viewW = window.innerWidth;
  viewH = window.innerHeight;
  hudCanvas.width = Math.round(viewW * dpr);
  hudCanvas.height = Math.round(viewH * dpr);
  hud.setTransform(dpr, 0, 0, dpr, 0, 0);
  scene.resize(viewW, viewH);
}
window.addEventListener('resize', resize);
resize();

const keys = new Set();
const mouse = { x: 0, y: 0, down: false, dragging: false, lastX: 0, lastY: 0, hoverId: null };

function currentInput() {
  let strafe = 0;
  let fwd = 0;
  if (keys.has('arrowleft') || keys.has('a')) strafe -= 1;
  if (keys.has('arrowright') || keys.has('d')) strafe += 1;
  if (keys.has('arrowup') || keys.has('w')) fwd += 1;
  if (keys.has('arrowdown') || keys.has('s')) fwd -= 1;
  const { fx, fz, rx, rz } = scene.inputBasis();
  return {
    x: fx * fwd + rx * strafe,
    y: fz * fwd + rz * strafe,
    sprint: keys.has('shift'),
    silent: false,
  };
}

function firstUnfinishedLevel() {
  for (let i = 0; i < LEVELS.length; i++) {
    if (!world.best[String(i)]) return i;
  }
  return 0;
}

function activate(id) {
  initSound();
  if (id.startsWith('level-') && !world.isUnlocked(Number(id.slice(6)))) {
    playCue('bump');
    return;
  }
  playCue('click');
  if (id === 'start') world.startLevel(firstUnfinishedLevel());
  else if (id.startsWith('level-')) world.startLevel(Number(id.slice(6)));
  else if (id === 'pause' && world.screen === SCREEN_PLAY) world.screen = SCREEN_PAUSE;
  else if (id === 'resume' && world.screen === SCREEN_PAUSE) world.screen = SCREEN_PLAY;
  else if (id === 'restart') world.startLevel(world.levelIndex);
  else if (id === 'next') world.startLevel(Math.min(LEVELS.length - 1, world.levelIndex + 1));
  else if (id === 'menu') world.toTitle();
  if (world.screen === SCREEN_PLAY) scene.camAngle = 0;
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

  if (key === 'q') scene.orbit(90, 0);
  else if (key === 'e') scene.orbit(-90, 0);
  else if (key === 'm') {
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

hudCanvas.addEventListener('pointermove', (event) => {
  mouse.x = event.clientX;
  mouse.y = event.clientY;
  if (mouse.dragging) {
    scene.orbit(event.clientX - mouse.lastX, event.clientY - mouse.lastY);
    mouse.lastX = event.clientX;
    mouse.lastY = event.clientY;
    return;
  }
  const button = buttonAt(mouse.x, mouse.y);
  mouse.hoverId = button ? button.id : null;
  hudCanvas.style.cursor = button ? 'pointer' : 'grab';
});
hudCanvas.addEventListener('pointerdown', (event) => {
  initSound();
  mouse.x = event.clientX;
  mouse.y = event.clientY;
  const button = buttonAt(mouse.x, mouse.y);
  if (button) {
    activate(button.id);
    return;
  }
  mouse.down = true;
  mouse.dragging = true;
  mouse.lastX = event.clientX;
  mouse.lastY = event.clientY;
  hudCanvas.style.cursor = 'grabbing';
});
window.addEventListener('pointerup', () => {
  mouse.down = false;
  mouse.dragging = false;
  hudCanvas.style.cursor = 'grab';
});
hudCanvas.addEventListener('wheel', (event) => {
  event.preventDefault();
  scene.zoom(event.deltaY);
}, { passive: false });

let lastStatus = '';
function updateStatus() {
  let message = '';
  if (world.screen === SCREEN_TITLE) {
    message = 'Lika Liku Tembok 3D. Pilih pulau, atau tekan Enter untuk mulai bermain.';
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

// Juice: trauma-based screen shake and a brief hit-stop on the win.
let trauma = 0;
let shakeT = 0;
let timeScale = 1;
let hitStopUntil = 0;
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
      if (cue === 'bump') trauma = Math.min(1, trauma + 0.3);
      else if (cue === 'win') {
        trauma = Math.min(1, trauma + 0.8);
        timeScale = 0.05;
        hitStopUntil = now + 120;
      } else if (cue === 'gem') trauma = Math.min(1, trauma + 0.12);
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
  scene.draw(world, shot ? 0 : elapsed,
    13 * shake * Math.sin(shakeT * 1.7),
    9 * shake * Math.sin(shakeT * 2.3));
  drawHud(hud, world, {
    w: viewW,
    h: viewH,
    hoverId: mouse.hoverId,
    camAngle: scene.camAngle,
    project: (x, y, height) => scene.project(world, x, y, height),
  });
}
updateStatus();
scene.draw(world, 0);
drawHud(hud, world, {
  w: viewW, h: viewH, hoverId: null, camAngle: scene.camAngle,
  project: (x, y, height) => scene.project(world, x, y, height),
});
requestAnimationFrame(frame);
