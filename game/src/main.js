// Lantern League — match loop and human control.
// One job: wire input, AI, physics, audio and drawing into a playable match.
// You are LANTERN (orange), attacking right in the first half.

import {
  PITCH, CENTER, HALF_SECONDS, clamp, dist,
  createMatch, setupScene, setBanner, startSecondHalf, endMatch, updateConfetti,
} from './match-state.js';
import { updateBall, finishPendingKickoff } from './ball-physics.js';
import {
  BASE_SPEED, updateAI, updateRestartJog, updateStamina,
  passBall, throughBall, shootBall, chargeShot, pressBallCarrier, choosePassTarget,
} from './players-ai.js';
import { createInput, readMoveVector, isSprinting } from './input-controls.js';
import { drawStadium, drawPitch, drawAimAndTarget, drawPlayers, drawBall, drawConfetti } from './pitch-render.js';
import {
  drawScoreboard, drawBanner, drawPowerMeter, drawControlsBar,
  drawPaused, drawFullTime, PLAY_AGAIN_BUTTON,
} from './hud-scoreboard.js';
import { createAudio, coolCrowd } from './crowd-audio.js';

const canvas = document.getElementById('pitch');
const ctx = canvas.getContext('2d');
const audio = createAudio();

let S = createMatch();
const sceneParam = new URLSearchParams(window.location.search).get('scene');
if (sceneParam && ['kickoff', 'attack', 'goal', 'fulltime'].includes(sceneParam)) {
  setupScene(S, sceneParam);
}
let previousOwnerTeam = 0;

function restartMatch() {
  const difficulty = S.difficulty;
  const muted = S.muted;
  S = createMatch();
  S.difficulty = difficulty;
  S.muted = muted;
  previousOwnerTeam = 0;
  setBanner(S, 'KICK OFF', 'LANTERN 0 — 0 HARBOR', 1.6);
  S.events.push('whistle');
}

function humanHasBall() {
  return S.ball.owner === S.controlled && S.phase === 'play' && !S.paused;
}

function switchPlayer() {
  if (S.phase !== 'play') return;
  const ranked = S.players
    .map((p, i) => ({ i, d: dist(p.x, p.y, S.ball.x, S.ball.y) }))
    .filter(({ i }) => S.players[i].team === 0 && S.players[i].role !== 'GK')
    .sort((a, b) => a.d - b.d)
    .map(({ i }) => i);
  const at = ranked.indexOf(S.controlled);
  S.controlled = ranked[(at + 1) % ranked.length];
}

const input = createInput(canvas, {
  onFirstGesture: () => audio.ensureStarted(),
  onPass: () => {
    if (S.phase === 'fulltime') {
      const b = PLAY_AGAIN_BUTTON;
      const m = input.mouse;
      if (m.x >= b.x && m.x <= b.x + b.w && m.y >= b.y && m.y <= b.y + b.h) restartMatch();
      return;
    }
    if (humanHasBall()) passBall(S, S.controlled, S.aim);
  },
  onChargeStart: () => {
    if (humanHasBall()) { S.charge.active = true; S.charge.power = 0; }
  },
  onChargeRelease: () => {
    if (!S.charge.active) return;
    const power = Math.max(0.12, S.charge.power);
    S.charge.active = false;
    S.charge.power = 0;
    if (humanHasBall()) shootBall(S, S.controlled, S.aim, power);
  },
  onChargeCancel: () => { S.charge.active = false; S.charge.power = 0; },
  onThroughOrPress: () => {
    if (S.phase !== 'play' || S.paused) return;
    if (humanHasBall()) throughBall(S, S.controlled, S.aim);
    else pressBallCarrier(S, S.controlled);
  },
  onSwitchPlayer: switchPlayer,
  onPause: () => { if (S.phase !== 'fulltime') S.paused = !S.paused; },
  onRestart: () => restartMatch(),
  onMute: () => {
    S.muted = !S.muted;
    audio.setMuted(S.muted);
  },
  onDifficulty: (level) => {
    S.difficulty = level;
    setBanner(S, `LEVEL ${level}`, ['Easy — learn the ropes', 'Normal — a fair fight', 'Hard — Harbor hunt in packs'][level - 1], 1.3);
  },
  onConfirm: () => { if (S.phase === 'fulltime') restartMatch(); },
});

// The controlled Lantern: keyboard legs, sprint stamina, mouse-facing aim.
function updateControlled(dt) {
  const p = S.players[S.controlled];
  const move = readMoveVector(input);
  const moving = move.x !== 0 || move.y !== 0;
  const sprinting = isSprinting(input) && p.stamina > 0.04;
  let speed = BASE_SPEED * p.pace * (sprinting ? 1.42 : 1);
  if (S.ball.owner === S.controlled) speed *= 0.97; // ball at feet costs a touch
  const blend = Math.min(1, dt * 9);
  p.vx += (move.x * speed - p.vx) * blend;
  p.vy += (move.y * speed - p.vy) * blend;
  p.x = clamp(p.x + p.vx * dt, PITCH.x - 22, PITCH.x + PITCH.w + 22);
  p.y = clamp(p.y + p.vy * dt, PITCH.y - 10, PITCH.y + PITCH.h + 10);
  if (moving) p.face = Math.atan2(move.y, move.x);
  else if (S.ball.owner === S.controlled && input.usedMouse) {
    p.face = Math.atan2(S.aim.y - p.y, S.aim.x - p.x);
  }
  updateStamina(p, dt, sprinting, moving);
  p.celebrate = Math.max(0, p.celebrate - dt);
}

function updateAim() {
  if (input.usedMouse) {
    S.aim.x = clamp(input.mouse.x, 0, 1280);
    S.aim.y = clamp(input.mouse.y, 0, 720);
  } else {
    const p = S.players[S.controlled];
    S.aim.x = p.x + Math.cos(p.face) * 260;
    S.aim.y = p.y + Math.sin(p.face) * 260;
  }
  // Highlight who a pass would find, so the choice reads before the click.
  if (S.ball.owner >= 0 && S.players[S.ball.owner].team === 0 && S.phase === 'play') {
    if (!S.scene) S.passTarget = choosePassTarget(S, S.ball.owner, S.aim);
  } else if (!S.scene) {
    S.passTarget = -1;
  }
}

// Possession changes hand control to the right Lantern automatically.
function autoSwitch() {
  const owner = S.ball.owner;
  const ownerTeam = owner >= 0 ? S.players[owner].team : -1;
  if (ownerTeam === 0 && S.players[owner].role !== 'GK') {
    S.controlled = owner;
  } else if (ownerTeam === 1 && previousOwnerTeam !== 1) {
    let best = -1, bestD = Infinity;
    S.players.forEach((p, i) => {
      if (p.team !== 0 || p.role === 'GK') return;
      const d = dist(p.x, p.y, S.ball.x, S.ball.y);
      if (d < bestD) { bestD = d; best = i; }
    });
    if (best >= 0) S.controlled = best;
  }
  if (ownerTeam >= 0) previousOwnerTeam = ownerTeam;
}

function updateClock(dt) {
  if (S.phase !== 'play' && S.phase !== 'restart') return;
  S.clock += dt;
  if (S.clock < HALF_SECONDS) return;
  if (S.half === 1) {
    S.phase = 'halftime';
    S.phaseTimer = 2.8;
    S.charge.active = false;
    setBanner(S, 'HALF TIME', `LANTERN ${S.score[0]} — ${S.score[1]} HARBOR · ends swap`, 2.8);
    S.events.push('whistle', 'whistle');
    S.crowd = Math.min(1, S.crowd + 0.3);
  } else {
    endMatch(S);
  }
}

function update(dt) {
  S.time += dt;
  updateConfetti(S, dt);
  if (S.banner.t > 0 && S.banner.t < 900) S.banner.t -= dt;

  if (S.scene) {
    // Demo scenes hold their composition; only the living details move.
    if (S.scene === 'kickoff') S.clock += dt;
    updateAim();
    return;
  }
  if (S.paused) return;

  coolCrowd(S, dt);
  updateAim();
  chargeShot(S, dt);
  updateClock(dt);

  if (S.phase === 'play') {
    updateControlled(dt);
    updateAI(S, dt);
    updateBall(S, dt);
    autoSwitch();
  } else if (S.phase === 'restart') {
    S.phaseTimer -= dt;
    updateRestartJog(S, dt);
    if (S.pendingKickoff < 0) updateBall(S, dt); // ball waits in the net after a goal
    if (S.phaseTimer <= 0) {
      finishPendingKickoff(S);
      S.phase = 'play';
      S.events.push('whistle');
      autoSwitch();
    }
  } else if (S.phase === 'halftime') {
    S.phaseTimer -= dt;
    updateRestartJog(S, dt);
    if (S.phaseTimer <= 0) startSecondHalf(S);
  }
  // fulltime: the panel is up, confetti falls, the pitch stays visible.
}

function render() {
  drawStadium(ctx, S);
  drawPitch(ctx, S);
  drawAimAndTarget(ctx, S);
  drawPlayers(ctx, S);
  drawBall(ctx, S);
  drawConfetti(ctx, S);
  drawScoreboard(ctx, S);
  drawBanner(ctx, S);
  drawPowerMeter(ctx, S);
  drawControlsBar(ctx, S);
  drawPaused(ctx, S);
  drawFullTime(ctx, S);
}

let lastStamp = performance.now();
document.addEventListener('visibilitychange', () => {
  // A hidden tab should not concede goals: pause until the player returns.
  if (document.hidden && S.phase === 'play' && !S.scene) S.paused = true;
  lastStamp = performance.now();
});
function frame(stamp) {
  const dt = clamp((stamp - lastStamp) / 1000, 0, 0.033);
  lastStamp = stamp;
  update(dt);
  render();
  while (S.events.length > 0) audio.play(S.events.shift());
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
