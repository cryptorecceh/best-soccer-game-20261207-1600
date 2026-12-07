// Everything the eye sees, drawn in canvas 2D: the pitch with its marked
// areas, the stands and their crowd, the players in readable kits, the ball
// that reads at speed (and rises on a shot), the scoreboard and the clock,
// and every screen — menu, pause, full time, penalties. The renderer never
// touches the rules: it only paints the state it is handed, plus a `time`
// in seconds for the small animations (banner pulse, crowd wave, ball spin).
import { FIELD, GOAL, PALETTE, PITCH, PLAYER_RADIUS, TEAMS } from './config.js';
import { createRandom } from './random.js';

export const SCREEN_MENU = 0;
export const SCREEN_PLAY = 1;
export const SCREEN_PAUSED = 2;
export const SCREEN_OVER = 3;
export const SCREEN_SHOOTOUT = 4;

/** Menu button rects, in logical 1280x720 coordinates (main.js hit-tests them). */
export const LAYOUT = {
  teamCards: [
    { x: 190, y: 250, w: 280, h: 62 },
    { x: 500, y: 250, w: 280, h: 62 },
    { x: 810, y: 250, w: 280, h: 62 },
    { x: 190, y: 324, w: 280, h: 62 },
    { x: 500, y: 324, w: 280, h: 62 },
    { x: 810, y: 324, w: 280, h: 62 },
  ],
  modeButtons: [
    { x: 290, y: 428, w: 220, h: 46 },
    { x: 530, y: 428, w: 220, h: 46 },
    { x: 770, y: 428, w: 220, h: 46 },
  ],
  diffButtons: [
    { x: 380, y: 492, w: 150, h: 40 },
    { x: 565, y: 492, w: 150, h: 40 },
    { x: 750, y: 492, w: 150, h: 40 },
  ],
  kickoff: { x: 490, y: 556, w: 300, h: 54 },
  rematch: { x: 430, y: 560, w: 180, h: 50 },
  toMenu: { x: 670, y: 560, w: 180, h: 50 },
  nextMatch: { x: 490, y: 560, w: 300, h: 50 },
};

const CROWD_COLORS = ['#e8b820', '#d23b3b', '#2f6fd0', '#ececec', '#2e9e4f', '#e07b39', '#8a5fc0'];

function pitchCenterY() {
  return PITCH.y + PITCH.height / 2;
}

function goalMouthTop() {
  return pitchCenterY() - GOAL.width / 2;
}

function goalMouthBottom() {
  return pitchCenterY() + GOAL.width / 2;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const crowd = [];
  const rng = createRandom(20261207);
  for (let i = 0; i < 900; i += 1) {
    const top = rng() < 0.5;
    crowd.push({
      x: 30 + rng() * 1220,
      y: top ? 72 + rng() * 38 : 632 + rng() * 76,
      r: 2 + rng() * 2.4,
      color: CROWD_COLORS[Math.floor(rng() * CROWD_COLORS.length)],
      phase: rng() * Math.PI * 2,
    });
  }

  function drawCrowd(time, excited) {
    for (const dot of crowd) {
      const jump = excited ? Math.abs(Math.sin(time * 6 + dot.phase)) * 7 : Math.sin(time * 1.5 + dot.phase) * 1.2;
      ctx.fillStyle = dot.color;
      ctx.globalAlpha = 0.75;
      ctx.beginPath();
      ctx.arc(dot.x, dot.y - jump, dot.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawPitch() {
    // Mowing stripes.
    for (let i = 0; i < 12; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
      ctx.fillRect(PITCH.x + (i * PITCH.width) / 12, PITCH.y, PITCH.width / 12 + 1, PITCH.height);
    }
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 2;
    // Boundary.
    ctx.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    // Halfway line and centre circle.
    ctx.beginPath();
    ctx.moveTo(PITCH.x + PITCH.width / 2, PITCH.y);
    ctx.lineTo(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH.x + PITCH.width / 2, pitchCenterY(), 74, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.line;
    ctx.beginPath();
    ctx.arc(PITCH.x + PITCH.width / 2, pitchCenterY(), 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes and arcs, both ends.
    for (const side of [0, 1]) {
      const gx = side === 0 ? PITCH.x : PITCH.x + PITCH.width;
      const dir = side === 0 ? 1 : -1;
      ctx.strokeRect(Math.min(gx, gx + dir * 150), PITCH.y + 96, 150, PITCH.height - 192);
      ctx.strokeRect(Math.min(gx, gx + dir * 62), PITCH.y + 178, 62, PITCH.height - 356);
      ctx.beginPath();
      ctx.arc(gx + dir * 108, pitchCenterY(), 58, side === 0 ? -Math.PI / 3 : Math.PI - Math.PI / 3, side === 0 ? Math.PI / 3 : Math.PI + Math.PI / 3);
      ctx.stroke();
      // Corner arcs.
      for (const cy of [PITCH.y, PITCH.y + PITCH.height]) {
        ctx.beginPath();
        ctx.arc(gx, cy, 14, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    // Goals: posts and nets, drawn behind the line.
    for (const side of [0, 1]) {
      const gx = side === 0 ? PITCH.x : PITCH.x + PITCH.width;
      const dir = side === 0 ? -1 : 1;
      ctx.fillStyle = PALETTE.net;
      ctx.fillRect(Math.min(gx, gx + dir * GOAL.depth), goalMouthTop(), GOAL.depth, GOAL.width);
      ctx.strokeStyle = PALETTE.net;
      ctx.lineWidth = 1;
      for (let i = 1; i < 5; i += 1) {
        ctx.beginPath();
        ctx.moveTo(gx + dir * ((GOAL.depth * i) / 5), goalMouthTop());
        ctx.lineTo(gx + dir * ((GOAL.depth * i) / 5), goalMouthBottom());
        ctx.stroke();
      }
      for (let i = 1; i < 8; i += 1) {
        ctx.beginPath();
        ctx.moveTo(Math.min(gx, gx + dir * GOAL.depth), goalMouthTop() + (GOAL.width * i) / 8);
        ctx.lineTo(Math.max(gx, gx + dir * GOAL.depth), goalMouthTop() + (GOAL.width * i) / 8);
        ctx.stroke();
      }
      ctx.fillStyle = PALETTE.post;
      ctx.fillRect(gx - 3, goalMouthTop() - 4, 6, 8);
      ctx.fillRect(gx - 3, goalMouthBottom() - 4, 6, 8);
    }
  }

  function drawPlayer(p, time, controlled) {
    const team = TEAMS[p.team === 0 ? p.homeTeam : p.awayTeam] ?? null;
    const color = team ? team.color : '#888888';
    const trim = team ? team.trim : '#ffffff';
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(p.x + 2, p.y + 4, PLAYER_RADIUS, PLAYER_RADIUS * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
    const diving = p.diving > 0;
    const stretch = p.tackle > 0 ? 1.35 : 1;
    // Body: a dark outline first so every kit reads on the grass, then the
    // shirt colour with its trim ring.
    ctx.save();
    ctx.translate(p.x, p.y);
    if (diving) ctx.rotate(p.faceY >= 0 ? 0.5 : -0.5);
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.beginPath();
    ctx.ellipse(0, 0, PLAYER_RADIUS * stretch + 2.5, PLAYER_RADIUS / (stretch > 1 ? 1.25 : 1) + 2.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(0, 0, PLAYER_RADIUS * stretch, PLAYER_RADIUS / (stretch > 1 ? 1.25 : 1), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = trim;
    ctx.beginPath();
    ctx.ellipse(0, 0, PLAYER_RADIUS * stretch, PLAYER_RADIUS / (stretch > 1 ? 1.25 : 1), 0, 0, Math.PI * 2);
    ctx.stroke();
    // Facing tick.
    ctx.strokeStyle = trim;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(p.faceX * (PLAYER_RADIUS + 5), p.faceY * (PLAYER_RADIUS + 5));
    ctx.stroke();
    // Number.
    ctx.fillStyle = trim;
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.index + 1), 0, 0.5);
    ctx.restore();
    if (controlled) {
      // Gold ring, marker and stamina bar for the player you drive.
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER_RADIUS + 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = PALETTE.gold;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - PLAYER_RADIUS - 16);
      ctx.lineTo(p.x - 6, p.y - PLAYER_RADIUS - 26);
      ctx.lineTo(p.x + 6, p.y - PLAYER_RADIUS - 26);
      ctx.closePath();
      ctx.fill();
      const w = 34;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(p.x - w / 2, p.y + PLAYER_RADIUS + 8, w, 5);
      ctx.fillStyle = p.stamina > 30 ? PALETTE.gold : '#e5534b';
      ctx.fillRect(p.x - w / 2, p.y + PLAYER_RADIUS + 8, (w * p.stamina) / 100, 5);
    }
    if (p.role === 'GK') {
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER_RADIUS + 3, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawBall(ball, time) {
    const speed = Math.hypot(ball.vx, ball.vy);
    const spin = time * (2 + speed / 120);
    // Ground shadow shrinks as the ball rises.
    const shadowScale = Math.max(0.45, 1 - ball.z / 160);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(ball.x, ball.y + 3, 8 * shadowScale, 3.5 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();
    const bx = ball.x;
    const by = ball.y - ball.z;
    const r = 7 + ball.z * 0.02;
    ctx.fillStyle = PALETTE.ball;
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#222';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, Math.PI * 2);
    ctx.stroke();
    // Pentagon dots, spinning so the ball reads at speed.
    ctx.fillStyle = '#222';
    for (let i = 0; i < 3; i += 1) {
      const a = spin + (i * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.arc(bx + Math.cos(a) * r * 0.55, by + Math.sin(a) * r * 0.55, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawHud(state, ui) {
    ctx.fillStyle = PALETTE.hud;
    ctx.fillRect(0, 0, FIELD.width, 62);
    ctx.strokeStyle = PALETTE.hudEdge;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 62);
    ctx.lineTo(FIELD.width, 62);
    ctx.stroke();
    const home = TEAMS[state.home];
    const away = TEAMS[state.away];
    const clock = Math.floor(state.clock);
    const minute = Math.min(90, clock + 1);
    const halfLabel = state.phase === 'fulltime' ? 'FULL TIME' : state.half === 1 ? '1st HALF' : '2nd HALF';
    ctx.textBaseline = 'middle';
    // Home side.
    ctx.fillStyle = home.color;
    ctx.fillRect(24, 18, 26, 26);
    ctx.strokeStyle = home.trim;
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 18, 26, 26);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(home.short, 60, 32);
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(state.score[0]), 235, 32);
    // Clock.
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText(`${minute}'`, 640, 28);
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(halfLabel, 640, 50);
    // Away side.
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText(String(state.score[1]), 1045, 32);
    ctx.fillStyle = away.color;
    ctx.fillRect(1230, 18, 26, 26);
    ctx.strokeStyle = away.trim;
    ctx.lineWidth = 2;
    ctx.strokeRect(1230, 18, 26, 26);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(away.short, 1220, 32);
    ctx.textAlign = 'left';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.muted;
    const modeLabel = state.mode === 'tournament' ? 'Tournament' : state.mode === 'shootout' ? 'Shootout' : 'Quick Match';
    ctx.fillText(`${modeLabel} · ${ui.diffLabel}`, 300, 32);
    if (state.goldenGoal) {
      ctx.fillStyle = PALETTE.gold;
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('GOLDEN GOAL', 980, 32);
      ctx.textAlign = 'left';
    }
  }

  function drawBanner(state, time) {
    if (!state.banner) return;
    const age = state.clock - (state.banner.until - 3);
    const scale = 1 + Math.max(0, 0.25 - age * 0.5);
    ctx.save();
    ctx.translate(640, 300);
    ctx.scale(scale, scale);
    ctx.fillStyle = PALETTE.banner;
    const w = 520;
    ctx.fillRect(-w / 2, -52, w, 104);
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 2;
    ctx.strokeRect(-w / 2, -52, w, 104);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 54px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(state.banner.text, 0, -12);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText(state.banner.sub, 0, 30);
    ctx.restore();
  }

  function drawTeamCard(rect, team, selected) {
    ctx.fillStyle = selected ? '#1d3a24' : '#152a1a';
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    ctx.strokeStyle = selected ? PALETTE.gold : '#2c4a33';
    ctx.lineWidth = selected ? 3 : 1.5;
    ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);
    ctx.fillStyle = team.color;
    ctx.fillRect(rect.x + 12, rect.y + 12, 38, 38);
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 2;
    ctx.strokeRect(rect.x + 12, rect.y + 12, 38, 38);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 19px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(team.name, rect.x + 62, rect.y + 20);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText(`Pace ${Math.round(team.pace * 100)} · Shot ${Math.round(team.shooting * 100)} · Keep ${Math.round(team.keeping * 100)}`, rect.x + 62, rect.y + 44);
    if (selected) {
      ctx.fillStyle = PALETTE.gold;
      ctx.font = 'bold 22px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('✓', rect.x + rect.w - 14, rect.y + 20);
      ctx.textAlign = 'left';
    }
  }

  function drawMenu(state, ui, time) {
    ctx.fillStyle = 'rgba(8,18,11,0.72)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText('KAMPUNG CUP', 640, 108);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '24px system-ui, sans-serif';
    ctx.fillText('Street Soccer — five a side, ninety minutes, one cup', 640, 152);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText('Pick your team', 640, 224);
    TEAMS.forEach((team, i) => drawTeamCard(LAYOUT.teamCards[i], team, ui.selTeam === i));
    const modes = ['Quick Match', 'Tournament', 'Penalties'];
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    LAYOUT.modeButtons.forEach((rect, i) => {
      const selected = ui.selMode === i;
      ctx.fillStyle = selected ? '#1d3a24' : '#152a1a';
      ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
      ctx.strokeStyle = selected ? PALETTE.gold : '#2c4a33';
      ctx.lineWidth = selected ? 3 : 1.5;
      ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);
      ctx.fillStyle = selected ? PALETTE.gold : PALETTE.text;
      ctx.font = 'bold 18px system-ui, sans-serif';
      ctx.fillText(modes[i], rect.x + rect.w / 2, rect.y + rect.h / 2);
    });
    const diffs = ['Rookie', 'Pro', 'Legend'];
    LAYOUT.diffButtons.forEach((rect, i) => {
      const selected = ui.selDiff === i;
      ctx.fillStyle = selected ? '#1d3a24' : '#152a1a';
      ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
      ctx.strokeStyle = selected ? PALETTE.gold : '#2c4a33';
      ctx.lineWidth = selected ? 3 : 1.5;
      ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);
      ctx.fillStyle = selected ? PALETTE.gold : PALETTE.text;
      ctx.font = 'bold 16px system-ui, sans-serif';
      ctx.fillText(diffs[i], rect.x + rect.w / 2, rect.y + rect.h / 2);
    });
    const kick = LAYOUT.kickoff;
    const pulse = 0.75 + Math.sin(time * 3) * 0.25;
    ctx.globalAlpha = pulse;
    ctx.fillStyle = PALETTE.gold;
    ctx.fillRect(kick.x, kick.y, kick.w, kick.h);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#12210f';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText('KICK OFF', kick.x + kick.w / 2, kick.y + kick.h / 2);
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText('Move WASD / arrows · Sprint Shift · Pass J · Shoot K · Tackle L · Switch Q · Pause P', 640, 640);
    ctx.fillText('Mouse works on every button. ' + (ui.best ? `Best tournament: ${ui.best}.` : 'No tournament won yet — lift the cup!'), 640, 664);
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(8,18,11,0.78)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 52px system-ui, sans-serif';
    ctx.fillText('PAUSED', 640, 300);
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('P / Esc — resume · R — restart the match · M — back to the menu', 640, 360);
  }

  function drawOver(state, ui) {
    ctx.fillStyle = 'rgba(8,18,11,0.82)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    const home = TEAMS[state.home];
    const away = TEAMS[state.away];
    const youWon = state.winner === 0;
    const youLost = state.winner === 1;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = youWon ? PALETTE.gold : PALETTE.text;
    ctx.font = 'bold 54px system-ui, sans-serif';
    const title = state.draw ? 'IT ENDS LEVEL' : youWon ? 'YOU WIN THE MATCH!' : 'YOU LOSE';
    ctx.fillText(title, 640, 130);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 34px system-ui, sans-serif';
    const scoreLine = state.shootoutScore
      ? `${home.name} ${state.score[0]} — ${state.score[1]} ${away.name} (${state.shootoutScore})`
      : `${home.name} ${state.score[0]} — ${state.score[1]} ${away.name}`;
    ctx.fillText(scoreLine, 640, 190);
    // Scorers.
    ctx.font = '17px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.muted;
    if (state.scorers.length === 0) {
      ctx.fillText('No goals — a goalless stalemate.', 640, 232);
    } else {
      const lines = state.scorers.map((s) => `${s.minute}' ${TEAMS[s.team === 0 ? state.home : state.away].name}`);
      ctx.fillText('Goals: ' + lines.join(' · '), 640, 232);
    }
    // Stats table.
    const rows = [
      ['Shots', state.stats[0].shots, state.stats[1].shots],
      ['On target', state.stats[0].onTarget, state.stats[1].onTarget],
      ['Passes', `${state.stats[0].passesDone}/${state.stats[0].passes}`, `${state.stats[1].passesDone}/${state.stats[1].passes}`],
      ['Tackles won', state.stats[0].tackles, state.stats[1].tackles],
      ['Possession', `${possessionPct(state, 0)}%`, `${possessionPct(state, 1)}%`],
    ];
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(home.short, 520, 280);
    ctx.fillText(away.short, 760, 280);
    ctx.font = '17px system-ui, sans-serif';
    rows.forEach((row, i) => {
      const y = 312 + i * 28;
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText(row[0], 640, y);
      ctx.fillStyle = PALETTE.text;
      ctx.fillText(String(row[1]), 520, y);
      ctx.fillText(String(row[2]), 760, y);
    });
    if (ui.tourneyNote) {
      ctx.fillStyle = PALETTE.gold;
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.fillText(ui.tourneyNote, 640, 470);
    }
    // Buttons.
    const rematch = ui.tourneyNext ? LAYOUT.nextMatch : LAYOUT.rematch;
    ctx.fillStyle = PALETTE.gold;
    ctx.fillRect(rematch.x, rematch.y, rematch.w, rematch.h);
    ctx.fillStyle = '#12210f';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText(ui.tourneyNext ? 'NEXT MATCH' : 'REMATCH (R)', rematch.x + rematch.w / 2, rematch.y + rematch.h / 2);
    if (!ui.tourneyNext) {
      const menu = LAYOUT.toMenu;
      ctx.fillStyle = '#152a1a';
      ctx.fillRect(menu.x, menu.y, menu.w, menu.h);
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 2;
      ctx.strokeRect(menu.x, menu.y, menu.w, menu.h);
      ctx.fillStyle = PALETTE.text;
      ctx.fillText('MENU (M)', menu.x + menu.w / 2, menu.y + menu.h / 2);
    }
  }

  function possessionPct(state, team) {
    const total = state.stats[0].possession + state.stats[1].possession;
    if (total < 1) return 50;
    return Math.round((state.stats[team].possession / total) * 100);
  }

  function drawShootout(state, ui, time) {
    const so = state.shootout;
    if (!so) return;
    drawHud(state, ui);
    ctx.fillStyle = 'rgba(8,18,11,0.55)';
    ctx.fillRect(0, 62, FIELD.width, 110);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText(`PENALTIES — ROUND ${so.round}`, 640, 100);
    // Kick dots for each team.
    const home = TEAMS[state.home];
    const away = TEAMS[state.away];
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(home.short, 420, 140);
    ctx.fillText(away.short, 860, 140);
    for (let t = 0; t < 2; t += 1) {
      const kicks = so.kicks.filter((k) => k.team === t);
      const x0 = t === 0 ? 470 : 910;
      for (let i = 0; i < 5; i += 1) {
        const k = kicks[i];
        ctx.beginPath();
        ctx.arc(x0 + i * 26, 140, 8, 0, Math.PI * 2);
        if (!k) {
          ctx.strokeStyle = PALETTE.muted;
          ctx.lineWidth = 2;
          ctx.stroke();
        } else if (k.scored) {
          ctx.fillStyle = PALETTE.gold;
          ctx.fill();
        } else {
          ctx.fillStyle = '#e5534b';
          ctx.fill();
        }
      }
    }
    ctx.fillStyle = PALETTE.text;
    ctx.font = '19px system-ui, sans-serif';
    const prompt = so.turn === 0
      ? 'Your kick — aim with ← → (↑ centre), press K to shoot'
      : 'Their kick — pick your dive with ← → as he runs up';
    ctx.fillText(prompt, 640, 168);
    if (so.stage === 'aim') {
      // Aim zones under the goal the kicker faces.
      const goalX = so.turn === 0 ? PITCH.x + PITCH.width : PITCH.x;
      const cy = pitchCenterY();
      const zones = [-1, 0, 1];
      zones.forEach((z, i) => {
        const zx = goalX + (so.turn === 0 ? -1 : 1) * 0;
        const zy = cy + z * 58;
        const selected = (so.turn === 0 ? so.aim : so.gkAim) === i;
        ctx.fillStyle = selected ? PALETTE.gold : 'rgba(255,255,255,0.25)';
        ctx.beginPath();
        ctx.arc(zx + (so.turn === 0 ? -34 : 34), zy, selected ? 12 : 8, 0, Math.PI * 2);
        ctx.fill();
      });
    }
    if (so.result) {
      ctx.fillStyle = so.result === 'GOAL!' ? PALETTE.gold : '#e5534b';
      ctx.font = 'bold 44px system-ui, sans-serif';
      ctx.fillText(so.result, 640, 260);
    }
  }

  function draw(state, screen, ui, time) {
    ctx.clearRect(0, 0, FIELD.width, FIELD.height);
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Stands.
    ctx.fillStyle = PALETTE.standTop;
    ctx.fillRect(0, 62, FIELD.width, 52);
    ctx.fillRect(0, 626, FIELD.width, 94);
    const excited = state.lastEvent !== null && state.lastEvent.type === 'goal';
    drawCrowd(time, excited);
    drawPitch();
    // Players and ball (hidden under the menu overlay, visible in play).
    if (screen !== SCREEN_MENU) {
      const sorted = [...state.players].sort((a, b) => a.y - b.y);
      for (const p of sorted) {
        // The renderer needs each player's team def for colours; attach ids.
        drawPlayer({ ...p, homeTeam: state.home, awayTeam: state.away }, time, p.controlled && screen === SCREEN_PLAY);
      }
      drawBall(state.ball, time);
    }
    if (screen === SCREEN_MENU) {
      drawMenu(state, ui, time);
      return;
    }
    if (screen === SCREEN_SHOOTOUT) {
      drawShootout(state, ui, time);
      return;
    }
    drawHud(state, ui);
    drawBanner(state, time);
    if (screen === SCREEN_PAUSED) drawPaused();
    if (screen === SCREEN_OVER) drawOver(state, ui);
  }

  return { draw };
}
