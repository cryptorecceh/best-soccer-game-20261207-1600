// Boot and the one loop: input is read every frame, the match advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between four screens: menu,
// play, paused and full time; a tournament runs a semi-final and a final,
// and a knockout game level at 90 minutes goes to penalties.
//
// ?seed=N fixes the match. ?shot=start|play|goal|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, DIFFICULTY, STEP, TEAMS } from './config.js';
import { createRandom } from './random.js';
import { createMatch, EVENT_FULL, EVENT_GOAL, EVENT_HALF, EVENT_POST, EVENT_SAVE, EVENT_SHOOTOUT, EVENT_WHISTLE } from './world.js';
import { autopilotInput } from './ai.js';
import { ACTION_CONFIRM, ACTION_PASS, ACTION_PAUSE, ACTION_SHOOT, ACTION_SWITCH, ACTION_TACKLE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, LAYOUT, SCREEN_MENU, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_SHOOTOUT } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;
const MODES = ['quick', 'tournament', 'shootout'];
const DIFFS = ['rookie', 'pro', 'legend'];

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const audio = createAudio();
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return window.localStorage.getItem(BEST_KEY) ?? '';
  } catch {
    return '';
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, value);
  } catch {
    // Storage can be off (private windows): the best then lasts this visit only.
  }
}

function runShot(name) {
  const match = createMatch({
    home: 0, away: 2, mode: 'quick', difficulty: 'pro', random: createRandom(seed),
  });
  const scene = stageShot(name, match);
  const ui = { selTeam: 0, selMode: 0, selDiff: 1, diffLabel: 'Pro', best: readBest(), tourneyNote: '', tourneyNext: false };
  let painted = 0;
  function paint() {
    renderer.draw(match.state, scene.screen, ui, 2.5);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_MENU;
  let best = readBest();
  let selTeam = 0;
  let selMode = 0;
  let selDiff = 1;
  let match = null;
  let tourney = null;
  let tourneyNote = '';
  let tourneyNext = false;
  let accumulator = 0;
  let last = performance.now();
  let time = 0;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each goal.
  function announce(message) {
    status.textContent = message;
  }

  function diffLabel() {
    return DIFFICULTY[DIFFS[selDiff]].label;
  }

  function ui() {
    return { selTeam, selMode, selDiff, diffLabel: diffLabel(), best, tourneyNote, tourneyNext };
  }

  function randomOpponent(except) {
    const options = TEAMS.map((_, i) => i).filter((i) => i !== selTeam && !except.includes(i));
    return options[Math.floor(Math.random() * options.length)];
  }

  function newMatch() {
    let away = (selTeam + 2) % TEAMS.length;
    let mode = MODES[selMode];
    if (mode === 'tournament' && tourney) {
      away = tourney.stage === 'semi' ? tourney.oppSemi : tourney.oppFinal;
    }
    match = createMatch({
      home: selTeam, away, mode, difficulty: DIFFS[selDiff], random: createRandom(Math.floor(Math.random() * 4294967296)),
    });
    tourneyNote = '';
    tourneyNext = false;
    return match;
  }

  function newAttractMatch() {
    return createMatch({
      home: selTeam, away: (selTeam + 2) % TEAMS.length, mode: 'quick', difficulty: 'pro', random: createRandom(7),
    });
  }

  let attract = newAttractMatch();

  function startTournament() {
    const oppSemi = randomOpponent([]);
    const oppFinal = randomOpponent([oppSemi]);
    tourney = { stage: 'semi', oppSemi, oppFinal };
  }

  function startGame() {
    audio.resume();
    if (MODES[selMode] === 'tournament') startTournament();
    else tourney = null;
    newMatch();
    screen = SCREEN_PLAY;
    audio.whistle('short');
    announce(`Kick off. ${TEAMS[selTeam].name} against ${TEAMS[match.state.away].name}.`);
  }

  function backToMenu() {
    screen = SCREEN_MENU;
    match = null;
    tourney = null;
    tourneyNote = '';
    tourneyNext = false;
    attract = newAttractMatch();
    announce('Kampung Cup menu. Pick your team and kick off.');
  }

  function restartMatch() {
    audio.resume();
    newMatch();
    screen = SCREEN_PLAY;
    audio.whistle('short');
    announce('Match restarted.');
  }

  function nextTournamentMatch() {
    tourney.stage = 'final';
    newMatch();
    screen = SCREEN_PLAY;
    audio.whistle('short');
    announce(`The final. ${TEAMS[selTeam].name} against ${TEAMS[match.state.away].name}.`);
  }

  function finishMatch() {
    screen = SCREEN_OVER;
    const state = match.state;
    if (state.mode === 'tournament' && tourney) {
      if (state.winner === 0 && tourney.stage === 'semi') {
        tourneyNote = 'You reached the final!';
        tourneyNext = true;
      } else if (state.winner === 0 && tourney.stage === 'final') {
        tourneyNote = 'CHAMPIONS! You lifted the Kampung Cup!';
        tourneyNext = false;
        best = `Champions — ${TEAMS[selTeam].name} (${diffLabel()})`;
        saveBest(best);
      } else if (state.winner === 1 && tourney.stage === 'semi') {
        tourneyNote = 'Knocked out in the semi-final.';
        tourneyNext = false;
      } else if (state.winner === 1) {
        tourneyNote = 'Beaten in the final — so close.';
        tourneyNext = false;
      }
    }
    if (state.winner === 0) announce(`Full time. You win ${state.score[0]}-${state.score[1]}.`);
    else if (state.winner === 1) announce(`Full time. You lose ${state.score[0]}-${state.score[1]}.`);
    else announce(`Full time. It ends level ${state.score[0]}-${state.score[1]}.`);
  }

  function inRect(click, rect) {
    return click && click.x >= rect.x && click.x <= rect.x + rect.w && click.y >= rect.y && click.y <= rect.y + rect.h;
  }

  function handleMenuClick(click) {
    if (!click) return false;
    for (let i = 0; i < LAYOUT.teamCards.length; i += 1) {
      if (inRect(click, LAYOUT.teamCards[i])) {
        if (selTeam !== i) {
          selTeam = i;
          attract = newAttractMatch();
          audio.click();
        }
        return true;
      }
    }
    for (let i = 0; i < LAYOUT.modeButtons.length; i += 1) {
      if (inRect(click, LAYOUT.modeButtons[i])) {
        selMode = i;
        audio.click();
        return true;
      }
    }
    for (let i = 0; i < LAYOUT.diffButtons.length; i += 1) {
      if (inRect(click, LAYOUT.diffButtons[i])) {
        selDiff = i;
        audio.click();
        return true;
      }
    }
    if (inRect(click, LAYOUT.kickoff)) {
      startGame();
      return true;
    }
    return false;
  }

  function handleOverClick(click) {
    if (!click) return false;
    if (tourneyNext && inRect(click, LAYOUT.nextMatch)) {
      nextTournamentMatch();
      return true;
    }
    if (!tourneyNext && inRect(click, LAYOUT.rematch)) {
      restartMatch();
      return true;
    }
    if (!tourneyNext && inRect(click, LAYOUT.toMenu)) {
      backToMenu();
      return true;
    }
    return false;
  }

  // Menu keys: arrows cycle the team and the mode, Space starts.
  window.addEventListener('keydown', (event) => {
    if (screen !== SCREEN_MENU || event.repeat) return;
    if (event.code === 'ArrowLeft') selTeam = (selTeam + TEAMS.length - 1) % TEAMS.length;
    else if (event.code === 'ArrowRight') selTeam = (selTeam + 1) % TEAMS.length;
    else if (event.code === 'ArrowUp') selMode = (selMode + MODES.length - 1) % MODES.length;
    else if (event.code === 'ArrowDown') selMode = (selMode + 1) % MODES.length;
    else if (event.code === 'Digit1' || event.code === 'Digit2' || event.code === 'Digit3') selDiff = Number(event.code.slice(-1)) - 1;
    else return;
    attract = newAttractMatch();
    audio.click();
    event.preventDefault();
  });
  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    if (event.code === 'KeyR' && (screen === SCREEN_PLAY || screen === SCREEN_PAUSED || screen === SCREEN_OVER)) {
      if (screen === SCREEN_OVER && tourneyNext) nextTournamentMatch();
      else restartMatch();
    } else if (event.code === 'KeyM' && (screen === SCREEN_PAUSED || screen === SCREEN_OVER)) {
      backToMenu();
    }
  });

  function react(events, state) {
    if (events & EVENT_GOAL) {
      audio.cheer();
      const last = state.scorers[state.scorers.length - 1];
      announce(`Goal! ${TEAMS[last.team === 0 ? state.home : state.away].name} score. ${state.score[0]}-${state.score[1]}.`);
    }
    if (events & EVENT_SAVE) audio.click();
    if (events & EVENT_POST) audio.post();
    if (events & EVENT_HALF) audio.whistle('double');
    if (events & EVENT_FULL) {
      audio.whistle('long');
      audio.setMurmur(0.02);
      finishMatch();
    }
    if (events & EVENT_WHISTLE && !(events & (EVENT_HALF | EVENT_FULL))) audio.whistle('short');
    if (events & EVENT_SHOOTOUT) {
      audio.whistle('double');
      announce('Level at full time — penalties!');
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    time += dt;
    const actions = input.takeActions();
    const click = input.takeClick();

    if (screen === SCREEN_MENU) {
      if (click) handleMenuClick(click);
      if (actions & ACTION_CONFIRM) startGame();
      accumulator += dt;
      while (accumulator >= STEP) {
        const ev = attract.step(STEP, autopilotInput(attract.state, STEP));
        accumulator -= STEP;
        if (attract.state.phase === 'fulltime') attract = newAttractMatch();
        void ev;
      }
      renderer.draw(attract.state, SCREEN_MENU, ui(), time);
      return;
    }

    if (screen === SCREEN_PAUSED) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
      renderer.draw(match.state, SCREEN_PAUSED, ui(), time);
      return;
    }

    if (screen === SCREEN_OVER) {
      if (click) handleOverClick(click);
      renderer.draw(match.state, SCREEN_OVER, ui(), time);
      return;
    }

    // SCREEN_PLAY.
    if (actions & ACTION_PAUSE) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
      renderer.draw(match.state, SCREEN_PAUSED, ui(), time);
      return;
    }
    const move = input.move();
    const arrows = input.arrows();
    const worldInput = {
      mx: move.x, my: move.y,
      sprint: input.sprint(),
      pass: Boolean(actions & ACTION_PASS),
      shoot: Boolean(actions & ACTION_SHOOT),
      tackle: Boolean(actions & ACTION_TACKLE),
      switch: Boolean(actions & ACTION_SWITCH),
      confirm: Boolean(actions & ACTION_CONFIRM),
      left: arrows.left, right: arrows.right, up: arrows.up, down: arrows.down,
    };
    accumulator += dt;
    while (accumulator >= STEP && screen === SCREEN_PLAY) {
      const events = match.step(STEP, worldInput);
      worldInput.pass = false;
      worldInput.shoot = false;
      worldInput.tackle = false;
      worldInput.switch = false;
      worldInput.confirm = false;
      accumulator -= STEP;
      react(events, match.state);
      if (match.state.phase === 'fulltime') break;
    }
    if (screen === SCREEN_PLAY) {
      audio.setMurmur(match.state.phase === 'play' ? 0.05 : 0.02);
    }
    const drawScreen = screen === SCREEN_OVER
      ? SCREEN_OVER
      : match.state.phase === 'shootout' ? SCREEN_SHOOTOUT : SCREEN_PLAY;
    renderer.draw(match.state, drawScreen, ui(), time);
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Kampung Cup menu. Pick your team and kick off.');
  requestAnimationFrame(frame);

  // Read-only state handle for automated play tests; it does not affect play.
  window.__kampung = {
    state() {
      const controlled = match && match.state.players[match.state.controlled];
      return {
        screen,
        phase: match ? match.state.phase : null,
        clock: match ? Math.round(match.state.clock * 10) / 10 : null,
        score: match ? [...match.state.score] : null,
        controlled: controlled ? { x: Math.round(controlled.x), y: Math.round(controlled.y) } : null,
        mode: match ? match.state.mode : null,
      };
    },
  };
}

if (shot) runShot(shot);
else runGame();
