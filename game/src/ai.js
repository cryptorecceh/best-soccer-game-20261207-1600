// The autopilot: it plays the user's side the way a decent player would,
// so the screenshot scenes and the menu's attract mode show a real match
// instead of players standing still. It only produces the same input object
// a keyboard would (move, sprint, pass, shoot, tackle, switch); the match
// itself never knows the difference.
import { PITCH, STEP } from './config.js';
import { attackDir, defendedGoalX } from './world.js';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/** The pilot's own clock and the last second it shot, so it shapes moves
 * instead of shooting at the first sight of goal every time. */
let pilotTime = 0;
let lastShotAt = -10;

/**
 * One frame of input for the controlled player. `state` is the match state,
 * `dt` the step. Returns {mx, my, sprint, pass, shoot, tackle, switch}.
 * The pilot chases the ball, dribbles upfield, passes when pressed and
 * shoots when it is in range; it never uses the pause or confirm buttons.
 */
export function autopilotInput(state, dt) {
  pilotTime += dt;
  const input = { mx: 0, my: 0, sprint: false, pass: false, shoot: false, tackle: false, switch: false };
  if (state.phase !== 'play') return input;
  const controlled = state.players[state.controlled];
  if (!controlled) return input;
  const ball = state.ball;
  const cy = PITCH.y + PITCH.height / 2;
  const goalX = defendedGoalX(state, 1);
  const dir = attackDir(state, 0);

  if (ball.owner === controlled) {
    // With the ball: run at the goal, pass if someone is on top of us.
    const dGoal = Math.hypot(goalX - controlled.x, cy - controlled.y);
    let pressed = false;
    for (const p of state.players) {
      if (p.team !== 0 && Math.hypot(p.x - controlled.x, p.y - controlled.y) < 44) pressed = true;
    }
    if (dGoal < 300 && Math.abs(controlled.y - cy) < 200 && pilotTime - lastShotAt > 2) {
      lastShotAt = pilotTime;
      input.shoot = true;
      return input;
    }
    if (pressed && state.random() < 0.6) {
      input.pass = true;
      return input;
    }
    const tx = controlled.x + dir * 140;
    const ty = cy + (controlled.y - cy) * 0.35;
    const dx = tx - controlled.x;
    const dy = ty - controlled.y;
    const d = Math.hypot(dx, dy) || 1;
    input.mx = dx / d;
    input.my = dy / d;
    input.sprint = true;
    return input;
  }
  if (ball.owner !== null && ball.owner.team === 0) {
    // A teammate has it: drift into space ahead of the ball.
    const tx = clamp(ball.x + dir * 150, PITCH.x + 40, PITCH.x + PITCH.width - 40);
    const ty = clamp(ball.y + (controlled.y < ball.y ? -90 : 90), PITCH.y + 40, PITCH.y + PITCH.height - 40);
    const dx = tx - controlled.x;
    const dy = ty - controlled.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d > 24) {
      input.mx = dx / d;
      input.my = dy / d;
    }
    return input;
  }
  // The other side has it, or it is loose: chase it and tackle close in.
  const tx = ball.x + (ball.vx ?? 0) * 0.12;
  const ty = ball.y + (ball.vy ?? 0) * 0.12;
  const dx = tx - controlled.x;
  const dy = ty - controlled.y;
  const d = Math.hypot(dx, dy) || 1;
  input.mx = dx / d;
  input.my = dy / d;
  input.sprint = d > 120;
  if (ball.owner !== null && ball.owner.team === 1 && d < 34) input.tackle = true;
  return input;
}

/**
 * How long a scene plays before its screenshot, in seconds of match time.
 * The play scene is a real passage of play; the end scene plays a whole
 * match out at full speed.
 */
export const SCENE_SECONDS = { start: 5, play: 26, goal: 150, end: 600 };
export { STEP };
