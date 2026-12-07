// Lantern League — scoreboard, banners, power meter and end-of-match panel.
// One job: tell the score, the clock and the story of the match at a glance.

import { VIEW_W, VIEW_H, CENTER, TEAMS, formatClock, halfLabel, clamp } from './match-state.js';
import { CONTROLS_LINE } from './input-controls.js';

const DIFFICULTY_NAMES = ['EASY', 'NORMAL', 'HARD'];

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawScoreboard(ctx, S) {
  // Top bar: kits, names, score, clock, half, level and stamina.
  const grad = ctx.createLinearGradient(0, 0, 0, 54);
  grad.addColorStop(0, '#102a42');
  grad.addColorStop(1, '#0a1c2e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, 54);
  ctx.fillStyle = '#ffb347';
  ctx.fillRect(0, 52, VIEW_W, 2);

  ctx.textBaseline = 'middle';
  // Lantern block (left).
  ctx.fillStyle = TEAMS[0].kit;
  roundedRect(ctx, 18, 10, 34, 34, 7); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 17px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(TEAMS[0].short, 35, 28);
  ctx.textAlign = 'left';
  ctx.font = '900 25px "Segoe UI", Arial, sans-serif';
  ctx.fillText('LANTERN', 62, 28);

  // Harbor block (right).
  ctx.fillStyle = TEAMS[1].kit;
  roundedRect(ctx, VIEW_W - 52, 10, 34, 34, 7); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 17px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('H', VIEW_W - 35, 28);
  ctx.textAlign = 'right';
  ctx.font = '900 25px "Segoe UI", Arial, sans-serif';
  ctx.fillText('HARBOR', VIEW_W - 62, 28);

  // Centre score and clock.
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 34px "Segoe UI", Arial, sans-serif';
  ctx.fillText(`${S.score[0]} — ${S.score[1]}`, CENTER.x, 24);
  ctx.fillStyle = '#ffcf87';
  ctx.font = '800 16px "Segoe UI", Arial, sans-serif';
  ctx.fillText(`${formatClock(S)}  ·  ${halfLabel(S)}`, CENTER.x, 45);

  // Level, mute state and the controlled player's stamina.
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(232,244,255,0.85)';
  ctx.font = '700 13px "Segoe UI", Arial, sans-serif';
  ctx.fillText(`LEVEL ${S.difficulty} ${DIFFICULTY_NAMES[S.difficulty - 1]}`, 252, 20);
  ctx.fillText(S.muted ? 'SOUND OFF (M)' : 'SOUND ON (M)', 252, 40);

  const p = S.players[S.controlled];
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(232,244,255,0.85)';
  ctx.fillText(`No. ${p.num} STAMINA`, VIEW_W - 252, 20);
  const barW = 150, barX = VIEW_W - 252 - barW, barY = 32;
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  roundedRect(ctx, barX, barY, barW, 10, 5); ctx.fill();
  const stamina = clamp(p.stamina, 0, 1);
  ctx.fillStyle = stamina > 0.35 ? '#7ee8a2' : '#ff7b7b';
  if (stamina > 0.02) { roundedRect(ctx, barX, barY, barW * stamina, 10, 5); ctx.fill(); }
}

// Big centre banner for goals and restarts; scales in, then fades.
export function drawBanner(ctx, S) {
  if (!S.banner.text || S.banner.t <= 0 || S.phase === 'fulltime') return;
  const fade = clamp(S.banner.t / 0.45, 0, 1);
  // Pop in during the first moments only; scene banners park at t=999.
  const pop = S.banner.t > 3 ? 1 : 1 + clamp(S.banner.t - 1.95, 0, 0.45) * 0.4;
  ctx.save();
  ctx.globalAlpha = fade;
  ctx.translate(CENTER.x, 300);
  ctx.scale(pop, pop);
  ctx.fillStyle = 'rgba(6,18,30,0.78)';
  roundedRect(ctx, -300, -58, 600, 116, 18); ctx.fill();
  ctx.strokeStyle = '#ffb347';
  ctx.lineWidth = 3;
  roundedRect(ctx, -300, -58, 600, 116, 18); ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd23e';
  ctx.font = '900 58px "Segoe UI", Arial, sans-serif';
  ctx.fillText(S.banner.text, 0, -14);
  if (S.banner.sub) {
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 21px "Segoe UI", Arial, sans-serif';
    ctx.fillText(S.banner.sub, 0, 34);
  }
  ctx.restore();
}

// Shot charge: an arc over the shooter plus a labelled bar, green to red.
export function drawPowerMeter(ctx, S) {
  if (!S.charge.active) return;
  const owner = S.ball.owner;
  const power = clamp(S.charge.power, 0, 1);
  if (owner >= 0) {
    const p = S.players[owner];
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(p.x, p.y, 30, Math.PI * 0.75, Math.PI * 2.25); ctx.stroke();
    ctx.strokeStyle = power < 0.45 ? '#7ee8a2' : power < 0.75 ? '#ffd23e' : '#ff5d5d';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 30, Math.PI * 0.75, Math.PI * (0.75 + 1.5 * power));
    ctx.stroke();
  }
  const barW = 320, barX = CENTER.x - barW / 2, barY = 152;
  ctx.fillStyle = 'rgba(6,18,30,0.82)';
  roundedRect(ctx, barX - 12, barY - 24, barW + 24, 52, 12); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 13px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(power > 0.8 ? 'SHOT POWER — CHIP!' : 'SHOT POWER', CENTER.x, barY - 11);
  ctx.fillStyle = 'rgba(255,255,255,0.2)';
  roundedRect(ctx, barX, barY, barW, 14, 7); ctx.fill();
  const grad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
  grad.addColorStop(0, '#7ee8a2');
  grad.addColorStop(0.55, '#ffd23e');
  grad.addColorStop(1, '#ff5d5d');
  ctx.fillStyle = grad;
  if (power > 0.02) { roundedRect(ctx, barX, barY, barW * power, 14, 7); ctx.fill(); }
}

export function drawControlsBar(ctx, S) {
  ctx.fillStyle = '#08141f';
  ctx.fillRect(0, VIEW_H - 32, VIEW_W, 32);
  ctx.fillStyle = '#ffb347';
  ctx.fillRect(0, VIEW_H - 32, VIEW_W, 2);
  ctx.fillStyle = 'rgba(232,244,255,0.92)';
  ctx.font = '600 14.5px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(CONTROLS_LINE, CENTER.x, VIEW_H - 15);
}

export function drawPaused(ctx, S) {
  if (!S.paused) return;
  ctx.fillStyle = 'rgba(4,12,20,0.62)';
  ctx.fillRect(0, 54, VIEW_W, VIEW_H - 86);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 54px "Segoe UI", Arial, sans-serif';
  ctx.fillText('PAUSED', CENTER.x, 330);
  ctx.font = '700 20px "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = '#ffcf87';
  ctx.fillText('Press P to play on · R to restart the match', CENTER.x, 378);
}

// Full-time panel over the still-visible pitch: result, stats, play again.
export const PLAY_AGAIN_BUTTON = { x: CENTER.x - 150, y: 478, w: 300, h: 54 };

export function drawFullTime(ctx, S) {
  if (S.phase !== 'fulltime') return;
  ctx.fillStyle = 'rgba(4,12,20,0.38)';
  ctx.fillRect(0, 54, VIEW_W, VIEW_H - 86);
  const panelW = 620, panelH = 330;
  const px = CENTER.x - panelW / 2, py = 196;
  ctx.fillStyle = 'rgba(8,24,40,0.94)';
  roundedRect(ctx, px, py, panelW, panelH, 22); ctx.fill();
  ctx.strokeStyle = '#ffb347';
  ctx.lineWidth = 3;
  roundedRect(ctx, px, py, panelW, panelH, 22); ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd23e';
  ctx.font = '900 52px "Segoe UI", Arial, sans-serif';
  ctx.fillText('FULL TIME', CENTER.x, py + 52);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 44px "Segoe UI", Arial, sans-serif';
  ctx.fillText(`LANTERN ${S.score[0]} — ${S.score[1]} HARBOR`, CENTER.x, py + 112);
  ctx.fillStyle = '#ffcf87';
  ctx.font = '700 21px "Segoe UI", Arial, sans-serif';
  ctx.fillText(S.banner.sub || '', CENTER.x, py + 152);

  ctx.font = '600 17px "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = 'rgba(232,244,255,0.92)';
  const rows = [
    ['Shots', S.stats.shots],
    ['Passes', S.stats.passes],
    ['Saves', S.stats.saves],
  ];
  rows.forEach(([label, pair], i) => {
    const y = py + 192 + i * 27;
    ctx.textAlign = 'right';
    ctx.fillText(String(pair[0]), CENTER.x - 90, y);
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,207,135,0.95)';
    ctx.fillText(label.toUpperCase(), CENTER.x, y);
    ctx.fillStyle = 'rgba(232,244,255,0.92)';
    ctx.textAlign = 'left';
    ctx.fillText(String(pair[1]), CENTER.x + 90, y);
  });

  const b = PLAY_AGAIN_BUTTON;
  ctx.fillStyle = '#ff8a1e';
  roundedRect(ctx, b.x, b.y, b.w, b.h, 14); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 23px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('▶  PLAY AGAIN  (R)', CENTER.x, b.y + b.h / 2 + 1);
}
