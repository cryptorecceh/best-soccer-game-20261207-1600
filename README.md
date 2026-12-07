# Kampung Cup — Street Soccer

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/cryptorecceh/best-soccer-game-20261207-1600/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/cryptorecceh/best-soccer-game-20261207-1600/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

Five-a-side street soccer on a kampung pitch: pick one of six fictional
teams — Elang Sawah, Banteng Merah, Hiu Biru, Kancil Kuning, Komodo Hitam,
Merpati Putih — and play a ninety-minute match where one real second is one
game minute. Pass, press, shoot and tackle; your goalkeeper dives for
shots; throw-ins, corners and goal kicks keep the game moving; a draw in a
knockout game goes to penalties.

## Modes

- **Quick Match** — one game against a team of your choice. A draw stands.
- **Tournament** — a four-team bracket: win the semi-final, then the final,
  and lift the Kampung Cup.
- **Penalties** — straight to a shootout, five kicks each, then sudden death.

Three difficulties (Rookie, Pro, Legend) bend the computer side's pace,
reaction and goalkeeping; your own team always runs true.

## Controls

- Move: WASD or arrow keys · Sprint: Shift (drains stamina) · Pass: J or Z
- Shoot: K or X · Tackle: L or C · Switch player: Q or Tab · Pause: P or Esc
- Restart match: R · Back to menu: M · Menus: mouse click, or arrows + Space
- Penalties: aim with ← → (↑ for centre), press K to shoot; as goalkeeper,
  pick your dive with ← → as the kicker runs up.

## How it plays

You drive one outfield player (gold ring, stamina bar underneath); the game
switches you to the teammate nearest the ball when possession changes, and Q
switches on demand. Teammates hold their shape, make runs ahead of the
ball, and press in pairs when you lose it. Shots rise and dip; the keeper
tracks the ball along his line and dives for the corner a shot is heading
for. The crowd murmurs through the match and erupts on a goal; the whistle
blows for kickoff, halftime and full time. Full time brings the scorers and
a stats table: shots, on target, passes, tackles won, possession.

## Run it

```sh
node serve.ts   # then open http://localhost:8080
```

No build step, no network request, no library: `game/` is plain static
files (a canvas game in ES modules), all art drawn in code, all sound
synthesized with WebAudio. `main.ts` (Node 22, standard library only)
hands the game in: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`.

## Files

- `game/index.html` — the page; `game/src/main.js` — boot and the loop
- `game/src/world.js` — the match: rules, physics, restarts, shootout
- `game/src/ai.js` — the autopilot that plays your side for screenshots
- `game/src/render.js` — everything drawn: pitch, kits, ball, HUD, screens
- `game/src/input.js` — keyboard and pointer · `game/src/audio.js` — synth sound
- `game/src/config.js` — tuning, teams, formations · `game/src/random.js` — seeded RNG
- `game/src/shots.js` — the four screenshot scenes · `main.ts` — the hand-in
- `vendor/makefun-game.ts` — the kit's vendored library, unchanged
