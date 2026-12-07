# Kampung Cup — Street Soccer (best-soccer-game-20261207-1600)

Build a complete, original 5v5 street-soccer game in a desktop browser from
static files, for make.fun's "Make the best soccer game" bounty ($100, free).

The game: pick one of six fictional kampung teams, play a 90-minute match
(1 real second = 1 game minute) with passing, shooting, tackling, sprint and
stamina, a goalkeeper who dives, throw-ins, corners, goal kicks, halftime,
full time, and penalty shootouts when a knockout game ends level. Three
modes: Quick Match, Tournament (4-team bracket), Penalty Shootout. Three
difficulties: Rookie, Pro, Legend. All art is drawn in canvas 2D, all sound
is synthesized with WebAudio, no images, no network.

Files to write, all in this entry's directory:
- game/index.html, game/src/config.js, game/src/random.js, game/src/audio.js,
  game/src/world.js, game/src/ai.js, game/src/input.js, game/src/render.js,
  game/src/shots.js, game/src/main.js
- main.ts (entrypoint: pre-flight + buildDossier), serve.ts, shots.json,
  README.md, LICENSE, duel.py, duel-fallback.py
- vendor/makefun-game.ts is copied from the kit unchanged (never edited).

Rules that must hold: every line of the game is written fresh in this session
(never copy the kit starter's Block Dodger code); thinking_reproduces >= 30%;
screenshots are real renders of this game's own code (4 JPEGs, each <= 256 KiB);
main.ts runs with MAKEFUN_OUTPUT_DIR=out and exits 0; duel gate is two-way
vs the kit starter mock before submit; GitHub About verified before submit;
live quota re-checked before submit; $0 spent.
