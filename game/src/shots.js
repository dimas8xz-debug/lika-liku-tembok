// Screenshot scenes behind ?shot=start|play|win. Each plays the real game forward with
// the autopilot walking the solution, so frames show honest gameplay and the same seed
// always gives the same frame:
//   start — title over the Sulawesi island, 10 level cards with challenges
//   play  — mid-run Sulawesi: character in the maze, HUD, minimap half-filled
//   win   — Bali completed: stars, challenge banner, confetti

import { STEP } from './config.js';
import { SCREEN_TITLE } from './world.js';

const PLAY_FRACTION = 0.58;
const WIN_SETTLE_SECONDS = 0.85;

export function stageShot(name, world) {
  if (name === 'play') {
    world.startLevel(4);
    const targetSteps = Math.floor(world.maze.solutionSteps * PLAY_FRACTION);
    let guard = 0;
    while (world.steps < targetSteps && guard++ < 120 * 180) {
      world.step(STEP, world.autopilotInput());
    }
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
  for (let i = 0; i < 90; i++) world.step(STEP, { x: 0, y: 0, sprint: false, silent: true });
}
