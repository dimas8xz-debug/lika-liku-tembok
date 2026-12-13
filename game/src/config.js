// Lika Liku Tembok — shared constants: the five island levels, movement tuning and the
// tropical palette every renderer pass draws from. World units are tiles: the maze is a
// (2*cols+1) x (2*rows+1) tile grid where odd coordinates are corridor cells and even
// coordinates are hedge walls, so collision is a plain circle against solid tiles.

export const TILE = 30; // pixels per tile at zoom 1
export const PLAYER_RADIUS = 0.36; // in tiles
export const WALK_SPEED = 5.6; // tiles per second
export const SPRINT_SPEED = 8.2;
export const VIEW_RADIUS = 9.4; // fog reveal radius, in tiles
export const STEP = 1 / 120; // fixed simulation step, seconds

export const LEVELS = [
  { name: 'Bali', cols: 15, rows: 11, coins: 8, gems: 1, tagline: 'Pulau Dewata' },
  { name: 'Jawa', cols: 19, rows: 13, coins: 12, gems: 2, tagline: 'Tanah Para Raja' },
  { name: 'Sulawesi', cols: 25, rows: 17, coins: 16, gems: 2, tagline: 'Pulau Anggrek' },
  { name: 'Kalimantan', cols: 31, rows: 21, coins: 22, gems: 3, tagline: 'Hutan Belantara' },
  { name: 'Papua', cols: 39, rows: 27, coins: 30, gems: 4, tagline: 'Surga di Timur' },
];

export const COLORS = {
  oceanDeep: '#075e7d',
  oceanMid: '#0d8fb5',
  oceanFoam: '#bdf3ff',
  sand: '#f4d98c',
  sandDark: '#e0b96a',
  path: '#eed9a3',
  pathAlt: '#e7cf92',
  pathSpeck: '#d9bc76',
  hedgeBase: '#175c2c',
  hedgeMid: '#22793c',
  hedgeTop: '#35a353',
  hedgeLight: '#5cc46f',
  hedgeSparkle: '#8fe388',
  trunk: '#6d4c2f',
  gold: '#ffd93d',
  goldDeep: '#f0a51e',
  cream: '#fff8e1',
  panel: 'rgba(46,32,24,0.92)',
  panelEdge: '#d4a017',
  mist: 'rgba(13,20,48,0.93)',
  memory: 'rgba(10,16,42,0.48)',
  ink: '#2b1d12',
};

export const FLOWER_COLORS = ['#ff6b9d', '#ffd93d', '#ff8c42', '#c084fc', '#ffffff'];
export const GEM_COLORS = ['#22d3ee', '#f472b6', '#a78bfa', '#34d399'];
