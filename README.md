# Lika Liku Tembok

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/dimas8xz-debug/lika-liku-tembok/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/dimas8xz-debug/lika-liku-tembok/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

A complete original top-down maze game across the Indonesian archipelago,
built for the make.fun **Make the best maze game** bounty. Five island
mazes grow from Bali to Papua: lift the mist, fill in the map as you
explore, grab the gold hiding in the dead ends, and reach the golden
split gate as fast as you can — every run is timed and counted.

Built for the [maze game bounty](https://make.fun/bounty/best-maze-game-20261212-1200) on make.fun.

## How to play

- **WASD / arrow keys** — walk the explorer through the hedge maze
- **Shift** — sprint
- **Hold the mouse** — steer toward the pointer; click buttons and level cards
- **R** — restart the level · **P** — pause · **M** — mute
- **Enter / Space** — start, resume, or advance from the win screen

The golden gate always marks the way out: its pillar of light pierces
the mist, a compass arrow points to it when it is off-screen, and a gold
star pins it on the map. The clock starts on your first step.

## The islands

- **Five levels** — Bali, Jawa, Sulawesi, Kalimantan and Papua, each a
  bigger freshly-carved maze (15×11 up to 39×27 cells) with loops and
  shortcuts braided in; the gate stands on the cell farthest from the
  start, so the solution is always a real trek
- **A map that fills as you go** — fog of war with line of sight: lit
  around you, dim memory where you have been, dark mist beyond; the
  corner minimap fills tile by tile and tracks how much you explored
- **Timed and counted runs** — live clock, step counter, coins and gems
  tallied, a star rating against par time, and best times saved per
  island in your browser
- **Treasure worth the detour** — spinning gold coins in the dead ends
  and glowing gems on the farthest corners
- **The scene** — turquoise sea with sun sparkles, a sandy shore with
  palms and foam, flower-dotted hedge walls, and a candi bentar split
  gate with pennants, a floating golden orb and a beam of light
- **Sound** — small WebAudio effects for steps, coins, gems and the win
  fanfare (no files)

## Run it

```
node serve.ts            # serves game/ on http://localhost:8080
```

Open http://localhost:8080 in a desktop browser. No network requests:
everything is plain files under game/.

## Screenshots

`?shot=start|play|win&seed=1` stages each scene deterministically
(see shots.json). The first screenshot by name is the cover.

## License

MIT — see LICENSE.
