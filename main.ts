// Kampung Cup — Street Soccer: the hand-in program for make.fun (Node 22, standard library only).
//
// The game is this directory's game/ folder: plain static files a desktop browser loads
// offline (game/index.html and its ES modules, no library, no network request). This program
// hands it in: it copies game/ and screenshots/ from beside this file to /output and writes
// /output/dossier.json, the summary the judge reads, using the vendored make.fun library.
//
// Before it copies anything it runs its own pre-flight: the entry the scorer would refuse
// on sight — a missing index.html, or screenshots that are not 3–4 JPEGs of at most 256 KiB
// each — is refused here instead, with a plain reason on stderr and exit code 1, so a
// broken hand-in never reaches the grader. buildDossier still has the last word: if it
// refuses, every refusal it can find is printed the same way.
//
// Serve the game locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { closeSync, cpSync, existsSync, lstatSync, mkdirSync, openSync, readdirSync, readSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import { DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES, type DossierCaps } from './vendor/makefun-game.ts';

/** The scorer's per-screenshot cap: 256 KiB. */
const MAX_SHOT_BYTES = 262144;
/** The screenshots this entry hands in: the menu, live play, a goal, full time. */
const MIN_SHOTS = 3;
const MAX_SHOTS = 4;

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/** A reason this entry is not handable, or null when the check passes. */
type Refusal = string | null;

function isFile(path: string): boolean {
  try {
    return lstatSync(path).isFile();
  } catch {
    return false;
  }
}

function isDir(path: string): boolean {
  try {
    return lstatSync(path).isDirectory();
  } catch {
    return false;
  }
}

/** game/ must hold the page the browser opens, at its root. */
function checkGame(): Refusal {
  if (!isDir(join(here, 'game'))) return 'game/ is missing or not a directory (it holds the static files, its index.html at its root)';
  const index = join(here, 'game', 'index.html');
  if (!isFile(index)) return 'game/index.html is missing (the page a browser opens, at game/\'s root)';
  if (lstatSync(index).size > INDEX_HTML_MAX_BYTES) {
    return `game/index.html is ${lstatSync(index).size.toLocaleString('en-US')} bytes (max ${INDEX_HTML_MAX_BYTES.toLocaleString('en-US')})`;
  }
  return null;
}

/** screenshots/ must hold 3–4 JPEGs, each at most 256 KiB; the first by name is the cover. */
function checkShots(): Refusal {
  const shotsDir = join(here, 'screenshots');
  if (!isDir(shotsDir)) return 'screenshots/ is missing or not a directory (it holds your PNG or JPEG screenshots, the first by name the cover)';
  const shots = readdirSync(shotsDir)
    .filter((name) => !name.startsWith('.') && isFile(join(shotsDir, name)))
    .sort();
  if (shots.length === 0) return 'screenshots/ holds no image (the first by name is the cover)';
  if (shots.length > MAX_SHOTS) return `screenshots/ has ${shots.length} files (max ${MAX_SHOTS}): ${shots.join(', ')}`;
  if (shots.length < MIN_SHOTS) return `screenshots/ has ${shots.length} file(s) (this entry hands in ${MIN_SHOTS}–${MAX_SHOTS}): ${shots.join(', ')}`;
  const pngHead = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (const name of shots) {
    const path = join(shotsDir, name);
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
      return `screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`;
    }
    const bytes = lstatSync(path).size;
    if (bytes > MAX_SHOT_BYTES) {
      return `screenshots/${name} is ${bytes.toLocaleString('en-US')} bytes (max ${MAX_SHOT_BYTES.toLocaleString('en-US')})`;
    }
    const head = Buffer.alloc(8);
    const fd = openSync(path, 'r');
    try {
      readSync(fd, head, 0, 8, 0);
    } finally {
      closeSync(fd);
    }
    const isPng = head.equals(pngHead);
    const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
    if (!isPng && !isJpeg) {
      return `screenshots/${name} is neither a PNG nor a JPEG (screenshots/ holds only the images: keep a file such as shots.json beside it)`;
    }
  }
  return null;
}

/** Every file under game/, with its size, walked the way buildDossier walks it. */
function gameFiles(): { path: string; bytes: number }[] {
  const found: { path: string; bytes: number }[] = [];
  const stack = [''];
  while (stack.length > 0) {
    const rel = stack.pop()!;
    const dir = rel === '' ? join(here, 'game') : join(here, 'game', rel);
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
      if (entry.isDirectory()) stack.push(path);
      else if (entry.isFile()) found.push({ path, bytes: lstatSync(join(here, 'game', path)).size });
    }
  }
  return found;
}

/** The game tree's own caps, from the scorer's gate: at most 993 entries, 48 MiB, no path over 1000 bytes. */
function checkGameTree(): Refusal {
  const files = gameFiles();
  if (files.length > 993) return `game/ has ${files.length.toLocaleString('en-US')} files (max 993)`;
  const total = files.reduce((sum, f) => sum + f.bytes, 0);
  if (total > 50331648) return `game/'s files come to ${total.toLocaleString('en-US')} bytes (max 50,331,648)`;
  const long = files.map((f) => f.path).filter((p) => Buffer.byteLength(p) > GAME_PATH_MAX_BYTES);
  if (long.length > 0) return `game/${long[0]} is a path of ${Buffer.byteLength(long[0]).toLocaleString('en-US')} bytes (max ${GAME_PATH_MAX_BYTES.toLocaleString('en-US')})`;
  return null;
}

// Refuse early, with a plain reason, before any file is copied.
const preflight: Refusal[] = [checkGame(), checkShots(), checkGameTree()].filter((r): r is string => r !== null);
if (preflight.length > 0) {
  for (const reason of preflight) console.error(`main.ts: ${reason}`);
  process.exitCode = 1;
} else {
  mkdirSync(out, { recursive: true });
  cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
  mkdirSync(join(out, 'screenshots'), { recursive: true });
  if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

  // The scorer's own caps (reference/gate.json): only text_max_bytes shapes the bytes; the others refuse an entry
  // the scorer would refuse (more than 4 screenshots or one over 256 KiB; more than 993 files in game/ or 48 MiB
  // of game files, in all, or a path under game/ over 1000 bytes).
  const caps: DossierCaps = {
    text_max_bytes: 163840,
    screenshots: { max: MAX_SHOTS, max_bytes: MAX_SHOT_BYTES },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  };
  try {
    writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
    const shots = readdirSync(join(out, 'screenshots')).filter((n) => !n.startsWith('.')).sort();
    console.log(`main.ts: handed in ${gameFiles().length} game files and ${shots.length} screenshots (${shots.join(', ')})`);
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    // buildDossier stops at its first refusal; print every one this program can find, then its own words.
    const found = [checkGame(), checkShots(), checkGameTree()].filter((r): r is string => r !== null);
    if (found.length === 0) {
      console.error(`main.ts: no dossier.json written: ${err.message}`);
    } else {
      console.error(
        [
          `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length === 1 ? '1 reason' : `${found.length} reasons`}):`,
          ...found.map((line) => `  ${line}`),
          `(buildDossier stopped at the first it met: ${err.message})`,
        ].join('\n'),
      );
    }
    process.exitCode = 1;
  }
}
