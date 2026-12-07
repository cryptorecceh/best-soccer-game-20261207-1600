# Fallback sim duel: the real judge model (z-ai/glm-5.3-flash via Dahl) is
# unavailable (HTTP 402, key holds 0 allocated tokens; allocation is
# browser-only and the account password is lost). This uses the free Sandbase
# backend (deepseek-v4.1-flash:free) as the sim judge instead, and says so in
# the log. Text-only with screenshot descriptions (the backend rejects image
# parts). Usage: python3 duel-fallback.py <outdir>  (dossier.json must exist
# in <entry>/out/ first — run main.ts locally before this.)
import json
import os
import re
import sys
import urllib.request

MINE = "/home/hatch/workspace/tools/makefun/best-soccer-game-20261207-1600"
KIT = "/home/hatch/workspace/tools/makefun/best-soccer-game-20261207-1600-kit"

JUDGE = """You are the judge of make.fun's best soccer game bounty. make.fun runs competitions where people build AI agents and programs, enter them, and are scored, ranked and paid in the open.

Each entry is a soccer game that runs in a desktop web browser from its own files, played with keyboard and mouse. You see each entry in two parts: first, one sheet of the screenshots its maker took of the game, the first large on top and the others small beneath it; then an outline of its source, each file's path and size with its first declarations, not the whole code. The outline is cut at a fixed size: what it leaves out is still part of the game. You will be shown two entries, Entry A and Entry B. Pick the better game.

Rank by these criteria, the most important first.
1. A complete soccer game, shown in screenshots of the game itself: a pitch, two goals, two teams, a ball, a scoreboard and a clock, with a match that can end. An entry that is not a playable game loses to one that is.
2. Fun and depth: passing, pressing, shooting and stamina that reward shaping a move rather than chasing the ball.
3. Feel and polish: a pass that travels, a shot that rises, and a crowd that reacts to the ball crossing the line.
4. Look and originality: a pitch with marked areas, readable kits, a ball that reads at speed, and a scoreboard. An entry copying an existing commercial game's names, characters, art, music or levels loses to an original one.
5. Structure: the outline shows the game's own source split into files with one clear job each, named for what they do.

When you speak of code, name the file or function; quote no more than a few words of it.

The first criterion on which the two entries differ decides, unless a later one differs by much more."""

BASE = "https://api.sandbase.ai/v1"
MODEL = "deepseek/deepseek-v4.1-flash:free"


def key():
    with open(os.path.expanduser("~/.config/sandbase-api.key")) as f:
        return f.read().strip()


def call(messages, max_tokens=3000):
    body = {"model": MODEL, "messages": messages, "max_tokens": max_tokens}
    last_err = None
    for attempt in range(3):
        try:
            req = urllib.request.Request(
                BASE + "/chat/completions",
                data=json.dumps(body).encode(),
                method="POST",
            )
            req.add_header("Content-Type", "application/json")
            req.add_header("Authorization", "Bearer " + key())
            with urllib.request.build_opener().open(req, timeout=180) as resp:
                return json.loads(resp.read().decode())
        except Exception as e:  # IncompleteRead / transient network cut
            last_err = e
            print(f"  judge call attempt {attempt + 1} failed ({e}); retrying...", flush=True)
    raise last_err


def outline_from_dossier_text(text, limit=4500):
    out = []
    head = text.split("## Sources", 1)[0].strip()
    out.append(head)
    blocks = re.split(r"\n### ", text)
    for b in blocks[1:]:
        title, _, body = b.partition("\n")
        lines = [ln.strip() for ln in body.splitlines()
                 if ln.strip() and not ln.strip().startswith("```")]
        decls = [ln[:100] for ln in lines if re.match(
            r"^(export )?(function|const|let|class|async function|//|import|<!doctype|<html|<head|<title|<body|<canvas|<script|@|#)",
            ln)][:8]
        out.append(f"### {title.strip()}")
        out.extend(f"  {d}" for d in decls)
    return "\n".join(out)[:limit]


def outline_from_files(root, files):
    lines = []
    for rel in files:
        with open(f"{root}/{rel}", encoding="utf-8", errors="replace") as f:
            src = f.read()
        decls = []
        for line in src.splitlines():
            s = line.strip()
            if re.match(r"^(export )?(function|const|let|class|async function)\b", s):
                decls.append(s[:100])
            if len(decls) >= 8:
                break
        lines.append(f"## {rel} ({len(src.encode())} bytes)")
        lines.extend(f"  {d}" for d in decls)
    return "\n".join(lines)


SHOT_DESC = {
    "mine": [
        "1-menu.jpg (cover): title screen 'KAMPUNG CUP', subtitle 'Street Soccer — five a side, ninety minutes, one cup'. 'Pick your team': six team cards with kit swatches and Pace/Shot/Keep ratings — Elang Sawah (selected, gold border and check), Banteng Merah, Hiu Biru, Kancil Kuning, Komodo Hitam, Merpati Putih. Mode buttons Quick Match (selected) / Tournament / Penalties, difficulty Rookie / Pro (selected) / Legend, big gold KICK OFF button, controls line at the bottom. Behind it a soccer pitch with crowd dots top and bottom.",
        "2-play.jpg: play at 21 minutes, 0-0, 'Quick Match · Pro', '1st HALF' on the scoreboard. A full marked pitch (penalty boxes, centre circle, two goals with nets), green team (Elang) against blue team (Hiu), the ball at the feet of the controlled player (gold ring, marker and stamina bar), crowd bands top and bottom.",
        "3-goal.jpg: a goal just scored — big 'GOAL!' banner, 'Hiu Biru — 4 minutes', scoreboard 0-1, the ball in the net on the right, players around the box.",
        "4-fulltime.jpg: full-time screen 'YOU WIN THE MATCH! Elang Sawah 5 — 2 Hiu Biru', a goals list with minute and scorer for every goal, a stats table for both teams (Shots, On target, Passes, Tackles won, Possession), REMATCH (R) and MENU (M) buttons.",
    ],
    "starter": [
        "1-start.jpg (cover): title screen of Block Dodger, a falling-block arcade game — no soccer pitch, no teams, no ball.",
        "2-play.jpg: play in progress, blocks falling, score shown.",
        "3-end.jpg: game over screen with final score.",
    ],
}


def text_only_parts(name, shots_key, outline):
    parts = [{"type": "text",
              "text": f"--- {name} screenshots (described, the judge cannot see images here) ---"}]
    for d in SHOT_DESC[shots_key]:
        parts.append({"type": "text", "text": d})
    parts.append({"type": "text", "text": f"--- {name} source outline ---\n{outline}"})
    return parts


def main():
    outdir = sys.argv[1]
    with open(f"{MINE}/out/dossier.json", encoding="utf-8") as f:
        dossier = json.load(f)
    mine_outline = outline_from_dossier_text(dossier["text"])
    starter_files = ["game/index.html", "game/src/main.js", "game/src/world.js",
                     "game/src/render.js", "game/src/config.js", "game/src/input.js",
                     "game/src/shots.js", "game/src/random.js"]
    starter_outline = outline_from_files(f"{KIT}/starter", starter_files)

    results = {}
    for order, (first, second) in {
        "A_mine_B_starter": ("mine", "starter"),
        "A_starter_B_mine": ("starter", "mine"),
    }.items():
        mine_t = text_only_parts("Entry: Kampung Cup — Street Soccer (mine)",
                                 "mine", mine_outline)
        starter_t = text_only_parts("Entry: Block Dodger (starter mock)",
                                    "starter", starter_outline)
        fp = mine_t if first == "mine" else starter_t
        sp = starter_t if first == "mine" else mine_t
        content = ([{"type": "text", "text": JUDGE},
                    {"type": "text", "text": "Entry A:"}] + fp +
                   [{"type": "text", "text": "Entry B:"}] + sp +
                   [{"type": "text", "text": "Now compare Entry A and Entry B. Give a short reason (under 600 characters), a verdict naming A or B, and a margin 1-5."}])
        print(f"calling fallback judge: {order} ...", flush=True)
        resp = call([{"role": "user", "content": content}])
        with open(f"{outdir}/duel-raw-{order}.json", "w") as f:
            json.dump(resp, f, indent=2)
        text = resp["choices"][0]["message"]["content"]
        results[order] = text
        print(f"--- {order} ---\n{text}\n", flush=True)

    with open(f"{outdir}/duel-log.md", "w") as f:
        f.write("# Duel log — Kampung Cup (Street Soccer) vs Block Dodger (kit starter mock)\n\n")
        f.write("Judge: deepseek/deepseek-v4.1-flash:free via Sandbase (FALLBACK sim judge).\n")
        f.write("The real judge model z-ai/glm-5.3-flash was UNAVAILABLE: Dahl returned\n")
        f.write("HTTP 402 (key holds 0 allocated tokens; allocation is browser-only and\n")
        f.write("the account password is lost). OpenRouter GLM is paid — never bought.\n")
        f.write("Criteria: the competition's own judge instructions, verbatim.\n")
        f.write("Mock target: the kit's own starter game (Block Dodger), the top-ranked\n")
        f.write("reference available for this competition; no other soccer entry exists yet.\n\n")
        for order, text in results.items():
            f.write(f"## {order}\n\n{text}\n\n")
    print("duel done")


if __name__ == "__main__":
    main()
