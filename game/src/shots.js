// The screenshot scenes behind ?shot=start|play|win. Each one plays the real game forward
// with the autopilot walking the solution path, so every frame is what a real run looks
// like and the same seed always gives the same frame:
//   start — the title screen over the Sulawesi island, level cards and all
//   play  — mid-run on Sulawesi: fog half-lifted, the corner map filling in, clock running
//   win   — Bali completed: stars, counted stats and confetti over the filled map

import { STEP } from './config.js';
import { SCREEN_TITLE } from './world.js';

const PLAY_FRACTION = 0.58; // share of the solution walked for the play scene
const WIN_SETTLE_SECONDS = 0.85; // confetti fall before the win frame

export function stageShot(name, world) {
  if (name === 'play') {
    world.startLevel(2);
    const targetSteps = Math.floor(world.maze.solutionSteps * PLAY_FRACTION);
    let guard = 0;
    while (world.steps < targetSteps && guard++ < 120 * 180) {
      world.step(STEP, world.autopilotInput());
    }
    // A few idle frames so the camera settles on the explorer.
    for (let i = 0; i < 40; i++) world.step(STEP, { x: 0, y: 0, sprint: false, silent: true });
    return;
  }
  if (name === 'win') {
    world.startLevel(0);
    let guard = 0;
    while (world.screen === 'play' && guard++ < 120 * 180) {
      world.step(STEP, world.autopilotInput());
    }
    for (let i = 0; i < WIN_SETTLE_SECONDS / STEP; i++) {
      world.step(STEP, { x: 0, y: 0, sprint: false, silent: true });
    }
    return;
  }
  world.toTitle();
  world.screen = SCREEN_TITLE;
  // Let the sea sparkles and pennants settle into a lively frame.
  for (let i = 0; i < 90; i++) world.step(STEP, { x: 0, y: 0, sprint: false, silent: true });
}
