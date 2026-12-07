// The screenshot scenes behind ?shot=start|play|goal|end. Each one plays the
// real rules forward from a fresh match for a fixed number of steps, steered
// by the autopilot (it plays the user's side), so the frame is what a real
// match looks like and the same seed always gives the same frame.
import { STEP } from './config.js';
import { autopilotInput, SCENE_SECONDS } from './ai.js';
import { EVENT_FULL, EVENT_GOAL } from './world.js';
import { SCREEN_MENU, SCREEN_OVER, SCREEN_PLAY } from './render.js';

/**
 * Set `match` to the named scene (start, play, goal or end; any other name
 * is start) and return the screen to draw over it.
 */
export function stageShot(name, match) {
  const { state, step } = match;
  if (name !== 'play' && name !== 'goal' && name !== 'end') {
    for (let i = 0; i < SCENE_SECONDS.start / STEP; i += 1) {
      step(STEP, autopilotInput(state, STEP));
    }
    return { screen: SCREEN_MENU };
  }
  if (name === 'play') {
    for (let i = 0; i < SCENE_SECONDS.play / STEP; i += 1) {
      step(STEP, autopilotInput(state, STEP));
      if (state.phase === 'fulltime') break;
    }
    // A goal banner would cover the middle of the frame: let it clear first
    // so the play shot shows open play, not a celebration.
    for (let i = 0; i < 8 / STEP && state.banner; i += 1) {
      step(STEP, autopilotInput(state, STEP));
      if (state.phase === 'fulltime') break;
    }
    return { screen: SCREEN_PLAY };
  }
  if (name === 'goal') {
    // Play until someone scores, then freeze on the celebration frame.
    for (let i = 0; i < SCENE_SECONDS.goal / STEP; i += 1) {
      const events = step(STEP, autopilotInput(state, STEP));
      if (events & EVENT_GOAL) break;
      if (state.phase === 'fulltime') break;
    }
    return { screen: SCREEN_PLAY };
  }
  // end: play a whole match out.
  for (let i = 0; i < SCENE_SECONDS.end / STEP; i += 1) {
    step(STEP, autopilotInput(state, STEP));
    if (state.phase === 'fulltime') break;
  }
  return { screen: SCREEN_OVER };
}
