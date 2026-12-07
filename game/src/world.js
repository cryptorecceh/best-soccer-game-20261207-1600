// The match: rules and state, with no drawing and no browser in it.
// A 5v5 street-soccer match on a fixed pitch: kickoff, goals, throw-ins,
// corners, goal kicks, halftime, full time, and a penalty shootout when a
// knockout game ends level. step() advances one fixed step and returns what
// happened as bit flags; the caller reacts with sound and banners. The user
// controls one outfield player (input); every other player is driven by the
// AI inside this file. All randomness comes from the seeded generator, so a
// match played with ?seed=N always unfolds the same way.
import { BALL, DIFFICULTY, FORMATION, GOAL, GOAL_CELEBRATION, HALFTIME_SECONDS, MATCH_MINUTES, HALF_MINUTES, PITCH, PLAYER, PLAYER_RADIUS, RESTART_WAIT, SHOOT, STEP, TEAM_SIZE, TEAMS } from './config.js';

export const EVENT_GOAL = 1;
export const EVENT_SAVE = 2;
export const EVENT_POST = 4;
export const EVENT_HALF = 8;
export const EVENT_FULL = 16;
export const EVENT_KICKOFF = 32;
export const EVENT_SHOOTOUT = 64;
export const EVENT_TACKLE = 128;
export const EVENT_WHISTLE = 256;

const GOAL_MOUTH = GOAL.width;
const CROSSBAR = 34;
/** Seconds a tackled player is stunned after losing the ball. */
const STUN_TIME = 0.4;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function dist(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return Math.sqrt(dx * dx + dy * dy);
}

/** The x of the goal line a team defends this half (0 = left, 1 = right). */
export function defendedGoalX(state, team) {
  const homeLeft = state.half === 1;
  const defendsLeft = team === 0 ? homeLeft : !homeLeft;
  return defendsLeft ? PITCH.x : PITCH.x + PITCH.width;
}

/** +1 when the team attacks to the right this half, -1 when to the left. */
export function attackDir(state, team) {
  const homeLeft = state.half === 1;
  const attacksRight = team === 0 ? homeLeft : !homeLeft;
  return attacksRight ? 1 : -1;
}

function teamDef(index) {
  return TEAMS[index];
}

function makePlayer(team, index, role, x, y) {
  return {
    team, index, role, x, y, vx: 0, vy: 0,
    faceX: team === 0 ? 1 : -1, faceY: 0,
    stamina: PLAYER.staminaMax, tackle: 0, tackleCd: 0,
    stun: 0, decide: 0, controlled: false, diving: 0,
  };
}

function formationSpot(state, team, roleIndex, shift) {
  const anchor = FORMATION[roleIndex];
  const dir = attackDir(state, team);
  const fx = dir === 1 ? anchor.x : 1 - anchor.x;
  const x = PITCH.x + (fx + shift) * PITCH.width;
  const y = PITCH.y + anchor.y * PITCH.height;
  return { x: clamp(x, PITCH.x + 20, PITCH.x + PITCH.width - 20), y };
}

export function createMatch(options) {
  const random = options.random;
  const home = options.home;
  const away = options.away;
  const diff = DIFFICULTY[options.difficulty] ?? DIFFICULTY.pro;
  const state = {
    random, home, away, mode: options.mode, difficulty: options.difficulty, diff,
    userTeam: 0, half: 1, clock: 0, phase: 'kickoff', phaseTimer: 0.8,
    score: [0, 0], players: [], ball: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, owner: null, lastTouch: 0 },
    stats: [
      { shots: 0, onTarget: 0, passes: 0, passesDone: 0, tackles: 0, possession: 0 },
      { shots: 0, onTarget: 0, passes: 0, passesDone: 0, tackles: 0, possession: 0 },
    ],
    scorers: [], banner: null, lastEvent: null, winner: -1, draw: false,
    restart: null, kickoffTeam: 0, controlled: 3, shootout: null, shootoutScore: '',
    goldenGoal: false, extraTime: 0,
  };
  for (let t = 0; t < 2; t += 1) {
    for (let i = 0; i < TEAM_SIZE; i += 1) {
      const spot = formationSpot(state, t, i, 0);
      state.players.push(makePlayer(t, i, FORMATION[i].role, spot.x, spot.y));
    }
  }
  state.players[3].controlled = true;
  placeKickoff(state, 0);
  // Shootout mode skips the match and goes straight to penalties.
  if (options.mode === 'shootout') startShootout(state);
  return {
    state,
    step: (dt, input) => stepMatch(state, dt, input),
    pass: (player) => doPass(state, player),
    shoot: (player) => doShoot(state, player),
    tackle: (player) => doTackle(state, player),
    switchPlayer: () => switchControlled(state),
    setControlled: (index) => setControlled(state, index),
  };
}

function teamPlayers(state, team) {
  return state.players.filter((p) => p.team === team);
}

function keeperOf(state, team) {
  return state.players[team * TEAM_SIZE];
}

function setControlled(state, index) {
  for (const p of teamPlayers(state, 0)) p.controlled = false;
  state.players[index].controlled = true;
  state.controlled = index;
}

function switchControlled(state) {
  const outfield = teamPlayers(state, 0).filter((p) => p.role !== 'GK');
  let best = outfield[0];
  let bestD = Infinity;
  for (const p of outfield) {
    if (p.index === state.controlled) continue;
    const d = dist(p.x, p.y, state.ball.x, state.ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  setControlled(state, best.index);
}

function nearestOutfield(state, team) {
  let best = null;
  let bestD = Infinity;
  for (const p of teamPlayers(state, team)) {
    if (p.role === 'GK') continue;
    const d = dist(p.x, p.y, state.ball.x, state.ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

function autoSwitch(state) {
  if (state.ball.owner && state.ball.owner.team === 0) {
    if (state.ball.owner.role !== 'GK') setControlled(state, state.ball.owner.index);
    return;
  }
  const near = nearestOutfield(state, 0);
  if (near && near.index !== state.controlled) setControlled(state, near.index);
}

function placeKickoff(state, team) {
  state.kickoffTeam = team;
  for (let t = 0; t < 2; t += 1) {
    for (let i = 0; i < TEAM_SIZE; i += 1) {
      const p = state.players[t * TEAM_SIZE + i];
      const spot = formationSpot(state, t, i, 0);
      p.x = spot.x;
      p.y = spot.y;
      p.vx = 0;
      p.vy = 0;
      p.stamina = PLAYER.staminaMax;
      p.tackle = 0;
      p.tackleCd = 0;
      p.stun = 0;
      p.faceX = attackDir(state, t);
      p.faceY = 0;
    }
  }
  const fw = state.players[team * TEAM_SIZE + 4];
  fw.x = PITCH.x + PITCH.width / 2 - attackDir(state, team) * 24;
  fw.y = PITCH.y + PITCH.height / 2;
  state.ball.x = PITCH.x + PITCH.width / 2;
  state.ball.y = PITCH.y + PITCH.height / 2;
  state.ball.z = 0;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.vz = 0;
  state.ball.owner = fw;
  state.ball.lastTouch = team;
  state.phase = 'kickoff';
  state.phaseTimer = 0.8;
  state.restart = null;
}

function setBanner(state, text, sub, seconds) {
  state.banner = { text, sub: sub ?? '', until: state.clock + seconds };
}

function noteEvent(state, type, team, text) {
  state.lastEvent = { type, team, text };
}

/** Give the ball to a player: it dribbles just ahead of them. */
function giveBall(state, player) {
  state.ball.owner = player;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.vz = 0;
  state.ball.z = 0;
  state.ball.lastTouch = player.team;
}

/** Release the ball loose with a velocity (and optional height). */
function looseBall(state, vx, vy, vz) {
  state.ball.owner = null;
  state.ball.vx = vx;
  state.ball.vy = vy;
  state.ball.vz = vz ?? 0;
}

function bestPassTarget(state, passer) {
  const dir = attackDir(state, passer.team);
  let best = null;
  let bestScore = -Infinity;
  for (const mate of teamPlayers(state, passer.team)) {
    if (mate === passer) continue;
    const dx = mate.x - passer.x;
    const dy = mate.y - passer.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < 30 || d > 620) continue;
    const forward = (dx * dir) / d;
    const facing = (dx * passer.faceX + dy * passer.faceY) / d;
    let open = 0;
    for (const opp of teamPlayers(state, 1 - passer.team)) {
      if (dist(opp.x, opp.y, mate.x, mate.y) < 70) open -= 1;
    }
    const score = forward * 2 + facing * 1.5 + open * 0.8 - d / 400;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

function doPass(state, player) {
  if (state.ball.owner !== player || state.phase !== 'play') return false;
  const target = bestPassTarget(state, player);
  if (!target) return false;
  const dx = target.x - player.x;
  const dy = target.y - player.y;
  const d = Math.sqrt(dx * dx + dy * dy) || 1;
  const lead = 0.25;
  const tx = target.x + target.vx * lead;
  const ty = target.y + target.vy * lead;
  const tdx = tx - player.x;
  const tdy = ty - player.y;
  const td = Math.sqrt(tdx * tdx + tdy * tdy) || 1;
  state.stats[player.team].passes += 1;
  state.ball.lastTouch = player.team;
  looseBall(state, (tdx / td) * BALL.passSpeed, (tdy / td) * BALL.passSpeed, 0);
  state.ball.passTarget = target;
  return true;
}

function doShoot(state, player) {
  if (state.ball.owner !== player || state.phase !== 'play') return false;
  const goalX = defendedGoalX(state, 1 - player.team);
  const cy = PITCH.y + PITCH.height / 2;
  const dx = goalX - player.x;
  const dy = cy - player.y;
  const d = Math.sqrt(dx * dx + dy * dy) || 1;
  // Long shots can miss the frame entirely; close shots only wobble a little.
  // The computer's miss rate follows the difficulty; the user's aim is steady.
  const isUser = player.team === 0;
  const missChance = isUser ? 0.05 : state.diff.shotError * 2.2;
  const miss = d > SHOOT.longRange && state.random() < missChance;
  let aimY;
  if (miss) {
    const side = state.random() < 0.5 ? -1 : 1;
    aimY = cy + side * (GOAL_MOUTH / 2 + 12 + state.random() * 30);
  } else {
    const wobble = isUser ? 9 : 26 * state.diff.shotError * 10 / 7;
    aimY = clamp(cy + player.faceY * 40 + (state.random() * 2 - 1) * wobble, cy - GOAL_MOUTH / 2 + 8, cy + GOAL_MOUTH / 2 - 8);
  }
  const adx = goalX - player.x;
  const ady = aimY - player.y;
  const ad = Math.sqrt(adx * adx + ady * ady) || 1;
  const far = d > SHOOT.longRange;
  const power = far ? BALL.shotSpeed * 0.92 : BALL.shotSpeed;
  state.stats[player.team].shots += 1;
  const onTarget = Math.abs(aimY - cy) < GOAL_MOUTH / 2 - 6;
  if (onTarget) state.stats[player.team].onTarget += 1;
  state.ball.lastTouch = player.team;
  looseBall(state, (adx / ad) * power, (ady / ad) * power, 240 + state.random() * 140);
  state.ball.shotBy = player.team;
  return true;
}

function doTackle(state, player) {
  if (player.tackleCd > 0 || player.tackle > 0 || state.phase !== 'play') return false;
  player.tackle = PLAYER.tackleTime;
  player.tackleCd = PLAYER.tackleCooldown;
  const owner = state.ball.owner;
  if (owner && owner.team !== player.team) {
    const d = dist(player.x, player.y, owner.x, owner.y);
    if (d < PLAYER.tackleRange + PLAYER_RADIUS) {
      const steal = state.random() < (player.team === 0 ? 0.85 : 0.55 + state.diff.reaction);
      if (steal) {
        giveBall(state, player);
        owner.stun = STUN_TIME;
        state.stats[player.team].tackles += 1;
        noteEvent(state, 'tackle', player.team, 'Tackle!');
        return true;
      }
    }
  }
  return true;
}

function movePlayer(state, p, dt, tx, ty, speed) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.sqrt(dx * dx + dy * dy);
  if (d < 2) {
    p.vx = 0;
    p.vy = 0;
    return;
  }
  const s = Math.min(speed, (d / dt) * 0.9);
  p.vx = (dx / d) * s;
  p.vy = (dy / d) * s;
  p.faceX = dx / d;
  p.faceY = dy / d;
}

function integratePlayer(state, p, dt) {
  p.x = clamp(p.x + p.vx * dt, PITCH.x + 6, PITCH.x + PITCH.width - 6);
  p.y = clamp(p.y + p.vy * dt, PITCH.y + 6, PITCH.y + PITCH.height - 6);
  if (p.stamina < PLAYER.staminaMax) {
    p.stamina = Math.min(PLAYER.staminaMax, p.stamina + PLAYER.staminaRefill * dt);
  }
  if (p.tackle > 0) p.tackle = Math.max(0, p.tackle - dt);
  if (p.tackleCd > 0) p.tackleCd = Math.max(0, p.tackleCd - dt);
  if (p.stun > 0) p.stun = Math.max(0, p.stun - dt);
  if (p.diving > 0) p.diving = Math.max(0, p.diving - dt);
}

/** Keep players from standing on top of each other. */
function separate(state) {
  const ps = state.players;
  for (let i = 0; i < ps.length; i += 1) {
    for (let j = i + 1; j < ps.length; j += 1) {
      const a = ps[i];
      const b = ps[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      const min = PLAYER_RADIUS * 2 - 2;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
}

function keeperThink(state, keeper, dt) {
  const ownGoalX = defendedGoalX(state, keeper.team);
  const cy = PITCH.y + PITCH.height / 2;
  const ball = state.ball;
  const dir = ownGoalX === PITCH.x ? 1 : -1;
  const gx = ownGoalX + dir * 22;
  // Track the ball along the goal line, clamped to the mouth.
  let targetY = clamp(ball.y, cy - GOAL_MOUTH / 2 + 10, cy + GOAL_MOUTH / 2 - 10);
  let speed = PLAYER.keeperSpeed * 0.7;
  // A shot on target: dive for where it will cross the line.
  if (!ball.owner && ball.vx !== 0) {
    const toward = (ownGoalX === PITCH.x && ball.vx < -80) || (ownGoalX === PITCH.x + PITCH.width && ball.vx > 80);
    const inLane = Math.abs(ball.y - cy) < GOAL_MOUTH / 2 + 60;
    if (toward && inLane && ball.z < 40) {
      const timeToLine = Math.abs((ownGoalX - ball.x) / ball.vx);
      const crossY = ball.y + ball.vy * timeToLine;
      targetY = clamp(crossY, cy - GOAL_MOUTH / 2 - 20, cy + GOAL_MOUTH / 2 + 20);
      // Difficulty only bends the computer keeper; yours dives true.
      const reachMul = keeper.team === 0 ? 1 : state.diff.keeperReach;
      speed = PLAYER.keeperSpeed * reachMul;
      keeper.diving = Math.max(keeper.diving, 0.25);
    }
  }
  // Never leave the box to chase a loose ball far away.
  if (ball.owner === null && Math.abs(ball.x - ownGoalX) < 190 && ball.z < 20) {
    movePlayer(state, keeper, dt, ball.x, ball.y, PLAYER.keeperSpeed);
    return;
  }
  movePlayer(state, keeper, dt, gx, targetY, speed);
}

function outfieldThink(state, p, dt) {
  const ball = state.ball;
  const myGoalX = defendedGoalX(state, p.team);
  const dir = attackDir(state, p.team);
  const hasBall = ball.owner !== null && ball.owner.team === p.team;
  const oppBall = ball.owner !== null && ball.owner.team !== p.team;
  const anchor = formationSpot(state, p.team, p.index, hasBall ? 0.08 : -0.06);
  const teamDef = TEAMS[p.team === 0 ? state.home : state.away];
  // Difficulty only bends the computer side; your own teammates run true.
  const pace = p.team === 0 ? teamDef.pace : teamDef.pace * state.diff.oppSpeed;
  const speed = PLAYER.speed * pace;
  p.decide -= dt;

  if (p.stun > 0) {
    p.vx = 0;
    p.vy = 0;
    return;
  }
  // A pass is coming to me: run to meet it instead of holding my shape.
  if (ball.owner === null && ball.passTarget === p) {
    movePlayer(state, p, dt, ball.x + ball.vx * 0.18, ball.y + ball.vy * 0.18, speed * 1.25);
    return;
  }
  if (ball.owner === p) {
    // I have the ball: dribble upfield, pass when pressed, shoot in range.
    const goalX = defendedGoalX(state, 1 - p.team);
    const cy = PITCH.y + PITCH.height / 2;
    const dGoal = dist(p.x, p.y, goalX, cy);
    let pressed = false;
    for (const opp of teamPlayers(state, 1 - p.team)) {
      if (dist(opp.x, opp.y, p.x, p.y) < 46) pressed = true;
    }
    if (p.decide <= 0) {
      p.decide = state.diff.reaction + state.random() * 0.15;
      if (dGoal < SHOOT.closeRange + 40 && Math.abs(p.y - cy) < 240) {
        doShoot(state, p);
        return;
      }
      if (pressed && state.random() < 0.75) {
        doPass(state, p);
        return;
      }
    }
    // Dribble: toward goal, but veer away from the nearest opponent.
    let tx = p.x + dir * 120;
    let ty = cy + (p.y - cy) * 0.4;
    let nearest = null;
    let nearestD = Infinity;
    for (const opp of teamPlayers(state, 1 - p.team)) {
      const d = dist(opp.x, opp.y, p.x, p.y);
      if (d < nearestD) {
        nearestD = d;
        nearest = opp;
      }
    }
    if (nearest && nearestD < 70) {
      ty += p.y < nearest.y ? -60 : 60;
    }
    movePlayer(state, p, dt, tx, ty, PLAYER.dribbleSpeed * pace);
    return;
  }
  if (hasBall) {
    // A teammate has it: spread out, one makes a run ahead of the ball.
    const run = p.index === 4;
    const tx = run ? anchor.x + dir * 130 : anchor.x + (ball.x - anchor.x) * 0.25;
    const ty = anchor.y + (ball.y - anchor.y) * 0.2;
    movePlayer(state, p, dt, tx, ty, speed);
    return;
  }
  if (oppBall) {
    // Press: the two nearest outfield players chase, the rest hold goal-side.
    const pressers = teamPlayers(state, p.team)
      .filter((q) => q.role !== 'GK')
      .sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y))
      .slice(0, 2);
    if (pressers.includes(p)) {
      const carrier = ball.owner;
      movePlayer(state, p, dt, carrier.x + carrier.vx * 0.15, carrier.y + carrier.vy * 0.15, speed * 1.04);
      // Close enough: lunge for the ball.
      if (dist(p.x, p.y, carrier.x, carrier.y) < PLAYER.tackleRange && p.tackleCd <= 0 && p.decide <= 0) {
        p.decide = state.diff.reaction;
        doTackle(state, p);
      }
      return;
    }
    const tx = anchor.x + (ball.x - anchor.x) * 0.3;
    const ty = anchor.y + (ball.y - anchor.y) * 0.3;
    movePlayer(state, p, dt, tx, ty, speed);
    return;
  }
  // Loose ball: the nearest outfield player of each team chases it.
  const mine = teamPlayers(state, p.team).filter((q) => q.role !== 'GK');
  let nearest = mine[0];
  let nearestD = Infinity;
  for (const q of mine) {
    const d = dist(q.x, q.y, ball.x, ball.y);
    if (d < nearestD) {
      nearestD = d;
      nearest = q;
    }
  }
  if (nearest === p) {
    movePlayer(state, p, dt, ball.x, ball.y, speed * 1.05);
  } else {
    movePlayer(state, p, dt, anchor.x, anchor.y, speed * 0.8);
  }
}

function driveControlled(state, input, dt) {
  const p = state.players[state.controlled];
  if (!p || state.phase !== 'play') return;
  if (p.stun > 0) {
    p.vx = 0;
    p.vy = 0;
    return;
  }
  const sprinting = input.sprint && p.stamina > 1;
  const hasBall = state.ball.owner === p;
  let speed = hasBall ? PLAYER.dribbleSpeed : PLAYER.speed;
  if (sprinting) {
    speed = hasBall ? PLAYER.dribbleSpeed * 1.25 : PLAYER.sprintSpeed;
    p.stamina = Math.max(0, p.stamina - PLAYER.staminaDrain * dt);
  }
  const mx = input.mx ?? 0;
  const my = input.my ?? 0;
  const mag = Math.sqrt(mx * mx + my * my);
  if (mag > 0.01) {
    const nx = mx / Math.max(1, mag);
    const ny = my / Math.max(1, mag);
    if (p.tackle > 0) {
      p.vx = nx * PLAYER.tackleLunge;
      p.vy = ny * PLAYER.tackleLunge;
    } else {
      p.vx = nx * speed;
      p.vy = ny * speed;
    }
    p.faceX = nx;
    p.faceY = ny;
  } else if (p.tackle > 0) {
    p.vx = p.faceX * PLAYER.tackleLunge;
    p.vy = p.faceY * PLAYER.tackleLunge;
  } else {
    p.vx = 0;
    p.vy = 0;
  }
  if (input.pass) doPass(state, p);
  if (input.shoot) doShoot(state, p);
  if (input.tackle) doTackle(state, p);
  if (input.switch) switchControlled(state);
}

/** Try to trap a slow, low loose ball. */
function tryTraps(state) {
  const ball = state.ball;
  if (ball.owner !== null || ball.z > 18) return;
  const speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
  if (speed > BALL.looseSpeed) return;
  let best = null;
  let bestD = Infinity;
  for (const p of state.players) {
    if (p.role === 'GK' && Math.abs(p.x - defendedGoalX(state, p.team)) > 200) continue;
    const d = dist(p.x, p.y, ball.x, ball.y);
    if (d < BALL.trapRadius && d < bestD) {
      bestD = d;
      best = p;
    }
  }
  if (best) {
    giveBall(state, best);
    if (ball.passTarget && ball.passTarget === best) {
      state.stats[best.team].passesDone += 1;
    }
    ball.passTarget = null;
    if (best.team === 0) autoSwitch(state);
  }
}

function goalScored(state, team) {
  state.score[team] += 1;
  const scorer = state.ball.lastTouch === team ? state.ball.shotBy : null;
  const minute = Math.floor(state.clock) + 1;
  state.scorers.push({ team, minute, by: team === 0 ? 'you' : 'cpu' });
  setBanner(state, 'GOAL!', `${TEAMS[team === 0 ? state.home : state.away].name} — ${minute}'`, GOAL_CELEBRATION);
  noteEvent(state, 'goal', team, 'GOAL!');
  state.phase = 'goal';
  state.phaseTimer = GOAL_CELEBRATION;
  if (state.goldenGoal) {
    state.winner = team;
    state.phase = 'fulltime';
    state.phaseTimer = 0;
    state.banner = null;
    noteEvent(state, 'full', team, 'Golden goal!');
  }
}

function startRestart(state, kind, team, x, y) {
  state.restart = { kind, team, x, y };
  state.phase = 'restart';
  state.phaseTimer = RESTART_WAIT;
  const taker = kind === 'goalkick'
    ? keeperOf(state, team)
    : nearestOutfield(state, team);
  if (taker) {
    taker.x = clamp(x, PITCH.x + 16, PITCH.x + PITCH.width - 16);
    taker.y = clamp(y, PITCH.y + 16, PITCH.y + PITCH.height - 16);
    state.ball.x = taker.x;
    state.ball.y = taker.y;
    state.ball.z = 0;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.vz = 0;
    state.ball.owner = taker;
    state.ball.lastTouch = team;
  }
  // Everyone else takes their shape; the taker's teammates spread for the pass.
  for (const p of state.players) {
    if (p === taker) continue;
    const spot = formationSpot(state, p.team, p.index, p.team === team ? 0.06 : -0.04);
    p.x = spot.x;
    p.y = spot.y;
    p.vx = 0;
    p.vy = 0;
  }
  if (team === 0) autoSwitch(state);
}

/** The ball left the pitch: goal, save, post, or a restart. Returns an event mask. */
function checkBallOut(state) {
  const ball = state.ball;
  if (ball.owner !== null) return 0;
  const cy = PITCH.y + PITCH.height / 2;
  const leftX = PITCH.x;
  const rightX = PITCH.x + PITCH.width;
  const topY = PITCH.y;
  const botY = PITCH.y + PITCH.height;
  let events = 0;

  // Over a touchline: throw-in for the team that did not touch it last.
  if (ball.y < topY || ball.y > botY) {
    const team = 1 - ball.lastTouch;
    const x = clamp(ball.x, leftX + 40, rightX - 40);
    const y = ball.y < topY ? topY + 4 : botY - 4;
    startRestart(state, 'throwin', team, x, y);
    return events;
  }
  // Past a goal line.
  if (ball.x < leftX - GOAL.depth || ball.x > rightX + GOAL.depth) {
    const attackingLeft = ball.x < leftX;
    const defending = attackingLeft ? 1 : 0;
    // It went in behind the goal without crossing the mouth: goal kick / corner.
    if (ball.lastTouch === defending) startRestart(state, 'corner', 1 - defending, attackingLeft ? leftX + 8 : rightX - 8, ball.y < cy ? topY + 8 : botY - 8);
    else startRestart(state, 'goalkick', defending, attackingLeft ? leftX + 130 : rightX - 130, cy);
    return events;
  }
  if (ball.x < leftX || ball.x > rightX) {
    const attackingLeft = ball.x < leftX;
    const defending = attackingLeft ? 1 : 0;
    const keeper = keeperOf(state, defending);
    const crossY = ball.y;
    const inMouth = Math.abs(crossY - cy) < GOAL_MOUTH / 2 - 4;
    const overBar = ball.z >= CROSSBAR;
    if (inMouth && !overBar) {
      // On target: the keeper saves it if he is close enough to the line it takes.
      // Difficulty only bends the computer keeper; yours saves true. A shot from
      // close in gives him less time, so his reach shrinks.
      const reachMul = defending === 0 ? 1 : state.diff.keeperReach;
      const shotDist = Math.abs((attackingLeft ? leftX : rightX) - ball.x);
      const reach = (38 * reachMul + (keeper.diving > 0 ? 18 : 0)) * (shotDist < 220 ? 0.7 : 1);
      if (Math.abs(keeper.y - crossY) < reach && ball.z < 40) {
        ball.x = attackingLeft ? leftX + 14 : rightX - 14;
        ball.y = crossY;
        giveBall(state, keeper);
        noteEvent(state, 'save', defending, 'Saved!');
        return EVENT_SAVE;
      }
      goalScored(state, 1 - defending);
      return EVENT_GOAL;
    }
    const nearPost = Math.abs(Math.abs(crossY - cy) - GOAL_MOUTH / 2) < 12 && ball.z < CROSSBAR;
    if (nearPost) {
      ball.vx = -ball.vx * 0.5;
      ball.x = attackingLeft ? leftX + 10 : rightX - 10;
      noteEvent(state, 'post', 1 - defending, 'Off the post!');
      return EVENT_POST;
    }
    if (overBar || !inMouth) {
      if (ball.lastTouch === defending) startRestart(state, 'corner', 1 - defending, attackingLeft ? leftX + 8 : rightX - 8, crossY < cy ? topY + 8 : botY - 8);
      else startRestart(state, 'goalkick', defending, attackingLeft ? leftX + 130 : rightX - 130, cy);
      return events;
    }
  }
  return events;
}

function stepBall(state, dt) {
  const ball = state.ball;
  if (ball.owner) {
    const o = ball.owner;
    ball.x = o.x + o.faceX * BALL.dribbleGap;
    ball.y = o.y + o.faceY * BALL.dribbleGap;
    ball.z = 0;
    return;
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  const damp = Math.exp(-0.9 * dt);
  ball.vx *= damp;
  ball.vy *= damp;
  if (Math.abs(ball.vx) < 6) ball.vx = 0;
  if (Math.abs(ball.vy) < 6) ball.vy = 0;
  if (ball.z > 0 || ball.vz !== 0) {
    ball.z += ball.vz * dt;
    ball.vz -= 1400 * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = Math.abs(ball.vz) > 90 ? -ball.vz * 0.45 : 0;
    }
  }
}

function advanceClock(state, dt) {
  state.clock += dt;
  if (state.clock >= HALF_MINUTES && state.half === 1) {
    state.half = 2;
    state.phase = 'halftime';
    state.phaseTimer = HALFTIME_SECONDS;
    setBanner(state, 'HALF TIME', `${TEAMS[state.home].name} ${state.score[0]} — ${state.score[1]} ${TEAMS[state.away].name}`, HALFTIME_SECONDS);
    noteEvent(state, 'half', -1, 'Half time');
    return EVENT_HALF | EVENT_WHISTLE;
  }
  if (state.clock >= MATCH_MINUTES) {
    state.clock = MATCH_MINUTES;
    return endMatch(state);
  }
  return 0;
}

function endMatch(state) {
  // A banner from a last-minute goal must not bleed onto the full-time screen.
  state.banner = null;
  if (state.score[0] !== state.score[1]) {
    state.winner = state.score[0] > state.score[1] ? 0 : 1;
    state.draw = false;
    state.phase = 'fulltime';
    noteEvent(state, 'full', state.winner, 'Full time');
    return EVENT_FULL | EVENT_WHISTLE;
  }
  // Level at 90': a knockout game goes to penalties, a friendly ends level.
  if (state.mode === 'tournament') {
    startShootout(state);
    return EVENT_SHOOTOUT | EVENT_WHISTLE;
  }
  state.winner = -1;
  state.draw = true;
  state.phase = 'fulltime';
  noteEvent(state, 'full', -1, 'Full time — level');
  return EVENT_FULL | EVENT_WHISTLE;
}

function startShootout(state) {
  state.phase = 'shootout';
  state.shootout = {
    round: 1, kicks: [], turn: 0, stage: 'aim', timer: 0,
    aim: 1, gkAim: 1, kicker: null, gk: null, result: '',
  };
  state.phaseTimer = 0;
  setBanner(state, 'PENALTIES', 'Five kicks each — pick a corner', 4);
  noteEvent(state, 'shootout', -1, 'Penalties');
  setupKick(state);
}

function setupKick(state) {
  const so = state.shootout;
  const kicking = so.turn;
  const defending = 1 - kicking;
  const goalX = defendedGoalX(state, defending);
  const cy = PITCH.y + PITCH.height / 2;
  const dir = goalX === PITCH.x ? 1 : -1;
  // Everyone else clears the box; the kicker and the keeper take their marks.
  for (const p of state.players) {
    const spot = formationSpot(state, p.team, p.index, 0);
    p.x = spot.x;
    p.y = spot.y;
    p.vx = 0;
    p.vy = 0;
  }
  const kicker = state.players[kicking * TEAM_SIZE + 4];
  kicker.x = goalX - dir * 190;
  kicker.y = cy;
  kicker.faceX = dir;
  kicker.faceY = 0;
  const gk = keeperOf(state, defending);
  gk.x = goalX + dir * 10;
  gk.y = cy;
  state.ball.x = kicker.x + dir * 22;
  state.ball.y = cy;
  state.ball.z = 0;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.vz = 0;
  state.ball.owner = kicker;
  state.ball.lastTouch = kicking;
  so.kicker = kicker;
  so.gk = gk;
  so.stage = 'aim';
  so.timer = 0;
  so.aim = 1;
  so.gkAim = 1;
  so.result = '';
}

function resolveKick(state) {
  const so = state.shootout;
  const kicking = so.turn;
  const defending = 1 - kicking;
  const goalX = defendedGoalX(state, defending);
  const cy = PITCH.y + PITCH.height / 2;
  // The keeper reads the shot: better keepers read more often, but never always.
  const readChance = 0.1 + (1 - state.diff.reaction) * 0.25;
  let gkZone = so.gkAim;
  if (defending === 1 && state.random() < readChance) gkZone = so.aim;
  if (defending === 1 && state.random() < 0.25) gkZone = 1 + Math.floor(state.random() * 3) - 1;
  const zones = [-1, 0, 1];
  const aimY = cy + zones[clamp(so.aim, 0, 2)] * 58;
  const scored = gkZone !== so.aim;
  const dir = goalX === PITCH.x ? 1 : -1;
  const dx = goalX - state.ball.x;
  const dy = aimY - state.ball.y;
  const d = Math.sqrt(dx * dx + dy * dy) || 1;
  looseBall(state, (dx / d) * 620, (dy / d) * 620, 120);
  state.ball.shotBy = kicking;
  so.kicks.push({ team: kicking, scored });
  so.result = scored ? 'GOAL!' : 'SAVED!';
  so.stage = 'fly';
  so.timer = 0;
  if (scored) {
    noteEvent(state, 'goal', kicking, 'Penalty scored!');
  } else {
    noteEvent(state, 'save', defending, 'Penalty saved!');
  }
}

function finishKick(state) {
  const so = state.shootout;
  const counts = [0, 0];
  const scored = [0, 0];
  for (const k of so.kicks) {
    counts[k.team] += 1;
    if (k.scored) scored[k.team] += 1;
  }
  const total = so.kicks.length;
  const done = counts[0] >= 5 && counts[1] >= 5;
  const decided = done
    ? scored[0] !== scored[1]
    : (counts[0] === 5 && scored[0] > scored[1] + (5 - counts[1]))
    || (counts[1] === 5 && scored[1] > scored[0] + (5 - counts[0]))
    || (total >= 6 && counts[0] === counts[1] && scored[0] !== scored[1] && total % 2 === 0 && counts[0] > 5);
  if (decided) {
    state.winner = scored[0] > scored[1] ? 0 : 1;
    state.draw = false;
    state.shootoutScore = `${scored[0]} — ${scored[1]} on penalties`;
    state.phase = 'fulltime';
    state.banner = null;
    noteEvent(state, 'full', state.winner, 'Penalties decided');
    return EVENT_FULL | EVENT_WHISTLE;
  }
  so.turn = 1 - so.turn;
  if (so.turn === 0) so.round += 1;
  setupKick(state);
  return 0;
}

function stepShootout(state, dt, input) {
  const so = state.shootout;
  if (!so) return 0;
  let events = 0;
  const userKicking = so.turn === 0;
  if (so.stage === 'aim') {
    if (userKicking) {
      if (input.left) so.aim = 0;
      if (input.right) so.aim = 2;
      if (input.up || input.down) so.aim = 1;
      if (input.shoot || input.confirm) resolveKick(state);
    } else {
      if (input.left) so.gkAim = 0;
      if (input.right) so.gkAim = 2;
      if (input.up || input.down) so.gkAim = 1;
      so.timer += dt;
      if (so.timer > 1.1) {
        so.aim = Math.floor(state.random() * 3);
        resolveKick(state);
      }
    }
    // The keeper shuffles on his line while the kicker aims.
    const cy = PITCH.y + PITCH.height / 2;
    so.gk.y = cy + Math.sin(state.clock * 3 + so.round) * 14;
    return events;
  }
  if (so.stage === 'fly') {
    stepBall(state, dt);
    so.timer += dt;
    // The keeper dives toward the zone he picked.
    const cy = PITCH.y + PITCH.height / 2;
    const zones = [-1, 0, 1];
    const targetY = cy + zones[clamp(so.gkAim, 0, 2)] * 58;
    movePlayer(state, so.gk, dt, so.gk.x, targetY, PLAYER.keeperSpeed);
    integratePlayer(state, so.gk, dt);
    if (so.timer > 0.7) {
      events |= finishKick(state);
    }
    return events;
  }
  return events;
}

function stepMatch(state, dt, input) {
  let events = 0;
  state.lastEvent = null;
  if (state.banner && state.clock > state.banner.until) state.banner = null;
  input = input ?? {};

  if (state.phase === 'shootout') {
    return stepShootout(state, dt, input);
  }
  if (state.phase === 'kickoff') {
    state.phaseTimer -= dt;
    if (state.phaseTimer <= 0) {
      state.phase = 'play';
      events |= EVENT_KICKOFF;
    }
    return events;
  }
  if (state.phase === 'goal') {
    state.phaseTimer -= dt;
    if (state.phaseTimer <= 0) {
      placeKickoff(state, 1 - (state.scorers.length > 0 ? state.scorers[state.scorers.length - 1].team : 0));
    }
    return events;
  }
  if (state.phase === 'halftime') {
    state.phaseTimer -= dt;
    if (state.phaseTimer <= 0) {
      placeKickoff(state, 1);
    }
    return events;
  }
  if (state.phase === 'restart') {
    state.phaseTimer -= dt;
    if (state.phaseTimer <= 0) {
      state.phase = 'play';
    }
    return events;
  }
  if (state.phase === 'fulltime') return events;
  if (state.phase !== 'play') return events;

  // Play: the clock runs, the user drives one player, the AI drives the rest.
  events |= advanceClock(state, dt);
  if (state.phase !== 'play') return events;

  driveControlled(state, input, dt);
  for (const p of state.players) {
    if (p.team === 0 && p.controlled) continue;
    if (p.role === 'GK') keeperThink(state, p, dt);
    else outfieldThink(state, p, dt);
  }
  for (const p of state.players) integratePlayer(state, p, dt);
  separate(state);
  stepBall(state, dt);
  tryTraps(state);
  events |= checkBallOut(state);
  // Possession belongs to the team that touched the ball last — a pass in
  // flight still belongs to the passing team until someone else traps it.
  state.stats[state.ball.lastTouch].possession += dt;
  return events;
}
