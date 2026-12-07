// Lantern League — ball physics: rolling, chipping, posts, goals and restarts.
// One job: move the ball honestly and call what happens when it crosses a line.

import {
  PITCH, CENTER, GOAL_HALF, CROSSBAR_Z, TEAMS,
  clamp, dist, resetKickoff, setBanner, spawnConfetti,
} from './match-state.js';

export const BALL_R = 7;
const GROUND_FRICTION = 0.62;   // velocity retained per second on the grass
const AIR_FRICTION = 0.88;      // a chipped ball carries further
const GRAVITY = 620;            // px/s^2 pulling a chip back down
const POST_R = 5;

// Strike the ball: direction, pace and lift. Ownership ends, last touch set.
export function kickBall(S, fromIndex, angle, pace, lift = 0) {
  const b = S.ball;
  b.vx = Math.cos(angle) * pace;
  b.vy = Math.sin(angle) * pace;
  b.vz = lift;
  b.owner = -1;
  if (fromIndex >= 0) b.lastTouch = S.players[fromIndex].team;
  S.events.push('kick');
}

export function ballSpeed(S) {
  return Math.hypot(S.ball.vx, S.ball.vy);
}

// Which team attacks the goal on this side? side -1 = left goal, +1 = right.
function attackerOfSide(S, side) {
  return S.dir[0] === side ? 0 : 1;
}

function awardGoal(S, side) {
  const scorerTeam = attackerOfSide(S, side);
  S.score[scorerTeam] += 1;
  S.scorer = S.ball.lastTouch === scorerTeam ? lastScorerIndex(S, scorerTeam) : -1;
  if (S.scorer >= 0) S.players[S.scorer].celebrate = 2.6;
  for (const p of S.players) if (p.team === scorerTeam) p.celebrate = Math.max(p.celebrate, 1.6);
  S.crowd = 1;
  spawnConfetti(S, 150);
  S.events.push('cheer', 'whistle');
  setBanner(S, 'GOAL!',
    `${TEAMS[0].name} ${S.score[0]} — ${S.score[1]} ${TEAMS[1].name}`,
    2.4);
  S.phase = 'restart';
  S.phaseTimer = 2.4;
  S.pendingKickoff = 1 - scorerTeam; // conceding team restarts
}

function lastScorerIndex(S, team) {
  // The forward is the usual finisher; an own goal still credits the
  // nearest attacker so somebody gets to celebrate.
  let best = team * 5 + 4, bestD = Infinity;
  S.players.forEach((p, i) => {
    if (p.team !== team || p.role === 'GK') return;
    const d = dist(p.x, p.y, S.ball.x, S.ball.y);
    if (d < bestD) { bestD = d; best = i; }
  });
  return best;
}

// Throw-in / corner / goal kick: place the ball, hand it to the nearest
// outfield player of the awarded team, freeze briefly so the call reads.
function awardRestart(S, team, x, y, label) {
  const b = S.ball;
  b.x = clamp(x, PITCH.x + 14, PITCH.x + PITCH.w - 14);
  b.y = clamp(y, PITCH.y + 14, PITCH.y + PITCH.h - 14);
  b.vx = 0; b.vy = 0; b.z = 0; b.vz = 0;
  let best = -1, bestD = Infinity;
  S.players.forEach((p, i) => {
    if (p.team !== team || p.role === 'GK') return;
    const d = dist(p.x, p.y, b.x, b.y);
    if (d < bestD) { bestD = d; best = i; }
  });
  const taker = S.players[best];
  taker.x = b.x - S.dir[team] * 18;
  taker.y = b.y;
  taker.face = S.dir[team] > 0 ? 0 : Math.PI;
  b.owner = best;
  b.lastTouch = team;
  setBanner(S, label, `${TEAMS[team].name} ball`, 1.5);
  S.events.push('whistle');
  S.phase = 'restart';
  S.phaseTimer = 1.5;
  S.pendingKickoff = -1;
}

function checkLines(S) {
  const b = S.ball;
  const inMouth = Math.abs(b.y - CENTER.y) < GOAL_HALF;
  if (b.x < PITCH.x) {
    if (inMouth && b.z < CROSSBAR_Z) return awardGoal(S, -1);
    if (inMouth && b.z >= CROSSBAR_Z) return awardRestart(S, 1 - attackerOfSide(S, -1), PITCH.x + 70, CENTER.y, 'OVER THE BAR · GOAL KICK');
    // Behind the left goal: corner if a defender touched last, else goal kick.
    const atk = attackerOfSide(S, -1);
    if (b.lastTouch !== atk) return awardRestart(S, atk, PITCH.x + 18, b.y < CENTER.y ? PITCH.y + 18 : PITCH.y + PITCH.h - 18, 'CORNER');
    return awardRestart(S, 1 - atk, PITCH.x + 70, CENTER.y, 'GOAL KICK');
  }
  if (b.x > PITCH.x + PITCH.w) {
    if (inMouth && b.z < CROSSBAR_Z) return awardGoal(S, 1);
    if (inMouth && b.z >= CROSSBAR_Z) return awardRestart(S, 1 - attackerOfSide(S, 1), PITCH.x + PITCH.w - 70, CENTER.y, 'OVER THE BAR · GOAL KICK');
    const atk = attackerOfSide(S, 1);
    if (b.lastTouch !== atk) return awardRestart(S, atk, PITCH.x + PITCH.w - 18, b.y < CENTER.y ? PITCH.y + 18 : PITCH.y + PITCH.h - 18, 'CORNER');
    return awardRestart(S, 1 - atk, PITCH.x + PITCH.w - 70, CENTER.y, 'GOAL KICK');
  }
  if (b.y < PITCH.y || b.y > PITCH.y + PITCH.h) {
    const team = 1 - b.lastTouch;
    return awardRestart(S, team, b.x, b.y < PITCH.y ? PITCH.y + 16 : PITCH.y + PITCH.h - 16, 'THROW-IN');
  }
}

// Posts are solid: a fast ball clangs away, a slow one dribbles off.
function bounceOffPosts(S) {
  const b = S.ball;
  const posts = [
    [PITCH.x, CENTER.y - GOAL_HALF], [PITCH.x, CENTER.y + GOAL_HALF],
    [PITCH.x + PITCH.w, CENTER.y - GOAL_HALF], [PITCH.x + PITCH.w, CENTER.y + GOAL_HALF],
  ];
  for (const [px, py] of posts) {
    const d = dist(b.x, b.y, px, py);
    if (d < POST_R + BALL_R && d > 0.001 && b.z < CROSSBAR_Z) {
      const nx = (b.x - px) / d, ny = (b.y - py) / d;
      const dot = b.vx * nx + b.vy * ny;
      if (dot < 0) {
        b.vx = (b.vx - 2 * dot * nx) * 0.72;
        b.vy = (b.vy - 2 * dot * ny) * 0.72;
        b.x = px + nx * (POST_R + BALL_R + 1);
        b.y = py + ny * (POST_R + BALL_R + 1);
        S.events.push('post');
        S.crowd = Math.min(1, S.crowd + 0.35);
      }
    }
  }
}

// A loose ball can be collected, blocked, or parried by a diving keeper.
function interactWithPlayers(S) {
  const b = S.ball;
  if (b.owner >= 0 || b.z > 26) return;
  const speed = ballSpeed(S);
  for (let i = 0; i < S.players.length; i++) {
    const p = S.players[i];
    const reach = p.role === 'GK' ? 26 + (p.dive > 0 ? 30 : 0) : 19;
    if (dist(p.x, p.y, b.x, b.y) > reach) continue;
    if (p.role === 'GK' && speed > 300) {
      // Parry: push the ball wide and away from goal, crowd loves it.
      const away = S.dir[p.team] > 0 ? 1 : -1;
      b.vx = away * (190 + speed * 0.22);
      b.vy = (b.y < CENTER.y ? -1 : 1) * (150 + speed * 0.18);
      b.vz = 90;
      b.lastTouch = p.team;
      S.stats.saves[p.team] += 1;
      S.crowd = Math.min(1, S.crowd + 0.45);
      S.events.push('cheer');
      setBanner(S, 'SAVED!', `${TEAMS[p.team].name} keeper keeps it out`, 1.2);
      return;
    }
    if (speed > 560 && p.role !== 'GK') {
      // Blocked by a body: deadens and drops loose.
      b.vx *= -0.18; b.vy *= 0.3; b.vz = 60;
      b.lastTouch = p.team;
      return;
    }
    if (p.cooldown <= 0 && speed < 620) {
      b.owner = i;
      b.vx = 0; b.vy = 0; b.vz = 0; b.z = 0;
      b.lastTouch = p.team;
      p.face = p.face; // keep facing; dribble offset follows it
      return;
    }
  }
}

export function updateBall(S, dt) {
  const b = S.ball;
  if (b.owner >= 0) {
    // Dribbled at the carrier's feet, slightly ahead of their facing.
    const p = S.players[b.owner];
    const tx = p.x + Math.cos(p.face) * 20;
    const ty = p.y + Math.sin(p.face) * 20;
    b.x += (tx - b.x) * Math.min(1, dt * 18);
    b.y += (ty - b.y) * Math.min(1, dt * 18);
    b.z = 0; b.vx = 0; b.vy = 0;
    return;
  }
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  if (b.z > 0 || b.vz > 0) {
    b.z += b.vz * dt;
    b.vz -= GRAVITY * dt;
    if (b.z <= 0) { b.z = 0; b.vz = Math.abs(b.vz) > 130 ? -b.vz * 0.42 : 0; }
  }
  const drag = Math.pow(b.z > 2 ? AIR_FRICTION : GROUND_FRICTION, dt);
  b.vx *= drag; b.vy *= drag;
  if (ballSpeed(S) < 6 && b.z === 0) { b.vx = 0; b.vy = 0; }
  b.spin += ballSpeed(S) * dt * 0.05;
  bounceOffPosts(S);
  interactWithPlayers(S);
  if (S.phase === 'play') checkLines(S);
}

// Called when a restart freeze ends after a goal: fresh kickoff formation.
export function finishPendingKickoff(S) {
  if (S.pendingKickoff >= 0) {
    resetKickoff(S, S.pendingKickoff, '');
    S.pendingKickoff = -1;
  }
}
