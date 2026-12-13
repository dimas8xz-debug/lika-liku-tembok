// Maze generation for one island. A recursive backtracker carves a perfect maze over the
// cell grid, then a light braid knocks through a few dead ends so runs have loops and
// shortcuts worth finding. The start sits in the bottom-left cell; the golden gate stands
// on the cell farthest from it by walking distance, so the solution is always a real trek.
// Coins favour dead ends and far corners (worth the detour), gems hide on the farthest
// cells of all. Everything is driven by the seeded rng: same seed, same island.

import { shuffle } from './random.js';

const DIRS = [
  { dx: 0, dy: -1, wall: 'n', opposite: 's' },
  { dx: 1, dy: 0, wall: 'e', opposite: 'w' },
  { dx: 0, dy: 1, wall: 's', opposite: 'n' },
  { dx: -1, dy: 0, wall: 'w', opposite: 'e' },
];

export function generateMaze(cols, rows, rng, coinCount, gemCount) {
  const cells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      cells.push({ x, y, n: true, e: true, s: true, w: true, visited: false });
    }
  }
  const at = (x, y) => (x < 0 || y < 0 || x >= cols || y >= rows ? null : cells[y * cols + x]);

  // Recursive backtracker (iterative, so the big Papua maze cannot blow the stack).
  const stack = [at(0, rows - 1)];
  stack[0].visited = true;
  while (stack.length > 0) {
    const cell = stack[stack.length - 1];
    const options = DIRS.filter((d) => {
      const next = at(cell.x + d.dx, cell.y + d.dy);
      return next && !next.visited;
    });
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const dir = options[Math.floor(rng() * options.length)];
    const next = at(cell.x + dir.dx, cell.y + dir.dy);
    cell[dir.wall] = false;
    next[dir.opposite] = false;
    next.visited = true;
    stack.push(next);
  }

  // Braid: open a second way out of some dead ends, for loops and escape routes.
  for (const cell of cells) {
    const open = DIRS.filter((d) => !cell[d.wall]);
    if (open.length !== 1 || rng() > 0.45) continue;
    const closed = DIRS.filter((d) => cell[d.wall] && at(cell.x + d.dx, cell.y + d.dy));
    if (closed.length === 0) continue;
    const dir = closed[Math.floor(rng() * closed.length)];
    cell[dir.wall] = false;
    at(cell.x + dir.dx, cell.y + dir.dy)[dir.opposite] = false;
  }

  const start = { x: 0, y: rows - 1 };
  const { dist, parent } = bfs(cells, cols, rows, start);

  // The gate stands on the farthest cell from the start.
  let exit = start;
  for (const cell of cells) {
    if (dist[cell.y * cols + cell.x] > dist[exit.y * cols + exit.x]) exit = { x: cell.x, y: cell.y };
  }
  const solution = [];
  for (let cur = exit; cur; cur = parent[cur.y * cols + cur.x]) solution.push({ x: cur.x, y: cur.y });
  solution.reverse();

  // Treasure placement: dead ends and distant cells first, never on start, exit or the
  // first steps of the solution, spread apart so each detour pays for itself.
  const onSolution = new Set(solution.slice(0, 4).map((c) => c.y * cols + c.x));
  const candidates = cells.filter((c) => {
    const id = c.y * cols + c.x;
    return !(c.x === start.x && c.y === start.y) && !(c.x === exit.x && c.y === exit.y) && !onSolution.has(id);
  });
  const deadEnds = shuffle(candidates.filter((c) => DIRS.filter((d) => !c[d.wall]).length === 1), rng);
  const far = [...candidates].sort((a, b) => dist[b.y * cols + b.x] - dist[a.y * cols + a.x]);
  const rest = shuffle([...candidates], rng);

  const taken = new Set();
  const place = (count, pools) => {
    const spots = [];
    for (const pool of pools) {
      for (const cell of pool) {
        if (spots.length >= count) return spots;
        const id = cell.y * cols + cell.x;
        if (taken.has(id)) continue;
        if (spots.some((s) => Math.abs(s.x - cell.x) + Math.abs(s.y - cell.y) < 3)) continue;
        taken.add(id);
        spots.push({ x: cell.x, y: cell.y, taken: false });
      }
    }
    return spots;
  };
  const gems = place(gemCount, [far, deadEnds, rest]);
  // About half the coins glitter along the solution itself, so a clean run still pays;
  // the rest hide in dead ends for explorers who detour.
  const pathPool = shuffle(solution.slice(5).filter((_, i) => i % 3 === 0), rng)
    .map((c) => cells[c.y * cols + c.x]);
  const onPath = place(Math.ceil(coinCount * 0.45), [pathPool]);
  const coins = [...onPath, ...place(coinCount - onPath.length, [deadEnds, rest, far])];

  // Solid-tile grid for collision and rendering: odd tiles are corridor cells, even tiles
  // are hedge unless a carved passage joins the cells either side of them.
  const tileCols = cols * 2 + 1;
  const tileRows = rows * 2 + 1;
  const solid = new Uint8Array(tileCols * tileRows).fill(1);
  for (const cell of cells) {
    solid[(cell.y * 2 + 1) * tileCols + (cell.x * 2 + 1)] = 0;
    if (!cell.e && cell.x + 1 < cols) solid[(cell.y * 2 + 1) * tileCols + (cell.x * 2 + 2)] = 0;
    if (!cell.s && cell.y + 1 < rows) solid[(cell.y * 2 + 2) * tileCols + (cell.x * 2 + 1)] = 0;
  }

  return {
    cols,
    rows,
    cells,
    tileCols,
    tileRows,
    solid,
    start,
    exit,
    solution,
    solutionSteps: solution.length - 1,
    coins,
    gems,
    isSolid(tx, ty) {
      if (tx < 0 || ty < 0 || tx >= tileCols || ty >= tileRows) return true;
      return solid[ty * tileCols + tx] === 1;
    },
  };
}

/** Breadth-first distances and parents over the cell graph, from `from`. */
export function bfs(cells, cols, rows, from) {
  const dist = new Int32Array(cols * rows).fill(-1);
  const parent = new Array(cols * rows).fill(null);
  const queue = [from];
  dist[from.y * cols + from.x] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cell = cells[queue[head].y * cols + queue[head].x];
    for (const dir of DIRS) {
      if (cell[dir.wall]) continue;
      const nx = cell.x + dir.dx;
      const ny = cell.y + dir.dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (dist[ny * cols + nx] !== -1) continue;
      dist[ny * cols + nx] = dist[cell.y * cols + cell.x] + 1;
      parent[ny * cols + nx] = { x: cell.x, y: cell.y };
      queue.push({ x: nx, y: ny });
    }
  }
  return { dist, parent };
}

/** Cell path from one cell to another (for the screenshot autopilot). */
export function findPath(maze, from, to) {
  const { parent } = bfs(maze.cells, maze.cols, maze.rows, from);
  const path = [];
  for (let cur = to; cur; cur = parent[cur.y * maze.cols + cur.x]) path.push({ x: cur.x, y: cur.y });
  return path.reverse();
}

/** Tile-centre coordinates of a maze cell. */
export function cellCentre(cell) {
  return { x: cell.x * 2 + 1.5, y: cell.y * 2 + 1.5 };
}
