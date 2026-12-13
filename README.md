# Lika Liku Tembok 3D

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/dimas8xz-debug/lika-liku-tembok/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/dimas8xz-debug/lika-liku-tembok/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

A complete original **3D** maze game across the Indonesian archipelago,
built for the make.fun **Make the best maze game** bounty. Ten island
mazes grow from Bali to Papua, each with its own palette and challenge:
walk the chibi explorer through hedge walls in third person, lift the
mist, fill in the map as you explore, grab the gold hiding in the dead
ends, and reach the golden split gate as fast as you can — every run is
timed and counted.

Built for the [maze game bounty](https://make.fun/bounty/best-maze-game-20261212-1200) on make.fun.

## How to play

- **WASD / arrow keys** — walk (camera-relative)
- **Shift** — sprint
- **Drag the mouse** — orbit the camera · **wheel** — zoom · **Q/E** — rotate
- **R** — restart the level · **P** — pause · **M** — mute
- **Enter / Space** — start, resume, or advance from the win screen
- Click level cards and buttons

The golden gate always marks the way out: its pillar of light pierces
the mist, a compass pill points to it, and a gold star pins it on the
minimap. The clock starts on your first step.

## The islands

- **Ten levels** — Bali, Lombok, Jawa, Sumatra, Sulawesi, Flores,
  Kalimantan, Maluku, Halmahera and Papua, each a bigger freshly-carved
  maze (15×11 up to 39×27 cells) with its own palette, loops and
  shortcuts braided in; the gate stands on the cell farthest from the
  start. Islands unlock one by one as you finish them
- **A challenge per island** — beat par, collect every coin or gem,
  finish in few steps, reveal 90%+ of the map, bump into hedges at most
  a handful of times, cross dense fog, or a coin-and-clock combo on
  Papua; the HUD tracks it live, the win screen awards a medal, and
  failing never blocks the next island
- **A map that fills as you go** — fog of war with line of sight:
  unexplored hedges sit in dark mist, explored ground stays as dim
  memory, and the corner minimap fills tile by tile
- **Timed and counted runs** — live clock, step counter, coins and gems
  tallied, a star rating against par time, best times saved per island
- **The 3D scene** — Three.js (vendored, offline): leaf-textured hedge
  boxes with soft shadows, stone-paver paths, a sandy island in a
  turquoise sea with palms, rocks, clouds and distant isles, a golden
  candi bentar split gate with a floating orb and beam of light, and a
  chibi explorer with safari hat, fluttering orange scarf and backpack
  whose arms and legs swing as he walks
- **Sound** — small WebAudio effects for steps, coins, gems and the win
  fanfare (no files)

## Run it

```
node serve.ts            # serves game/ on http://localhost:8080
```

Open http://localhost:8080 in a desktop browser. No network requests:
everything is plain files under game/ (Three.js is vendored in
game/vendor/three.min.js).

## Screenshots

`?shot=start|play|win&seed=1` stages each scene deterministically
(see shots.json). The first screenshot by name is the cover.

## License

MIT — see LICENSE. Three.js is MIT-licensed by the Three.js authors.
