// Lantern League — match state, formations, kickoff resets and demo scenes.
// One job: describe WHAT the match is. Physics, AI and drawing live elsewhere.

export const VIEW_W = 1280;
export const VIEW_H = 720;

// The full pitch is always on screen, both goals included.
export const PITCH = { x: 96, y: 122, w: 1088, h: 506 };
export const CENTER = { x: PITCH.x + PITCH.w / 2, y: PITCH.y + PITCH.h / 2 };
export const GOAL_HALF = 54;        // half the goal mouth, px
export const GOAL_DEPTH = 30;       // net depth drawn behind each line
export const CROSSBAR_Z = 42;       // ball height that clears the bar
export const HALF_SECONDS = 90;     // real seconds per half (shown as 45:00)

export const TEAMS = [
  { name: 'LANTERN', short: 'L', kit: '#ff8a1e', kitDark: '#c85e08', trim: '#fff3e0', gk: '#ffd23e', gkDark: '#c79a12' },
  { name: 'HARBOR', short: 'H', kit: '#12b5a5', kitDark: '#0a7d72', trim: '#e6fffb', gk: '#b388ff', gkDark: '#7e57c2' },
];

// 5v5 roles: goalkeeper, two defenders, a midfielder, a forward.
const ROLES = [
  { role: 'GK', num: 1, depth: 0.045, lane: 0.50, pace: 0.82 },
  { role: 'DF', num: 4, depth: 0.20, lane: 0.30, pace: 0.94 },
  { role: 'DF', num: 5, depth: 0.20, lane: 0.70, pace: 0.94 },
  { role: 'MF', num: 8, depth: 0.38, lane: 0.56, pace: 1.00 },
  { role: 'FW', num: 9, depth: 0.44, lane: 0.34, pace: 1.05 },
];

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function dist(ax, ay, bx, by) { return Math.hypot(bx - ax, by - ay); }
export function angleTo(ax, ay, bx, by) { return Math.atan2(by - ay, bx - ax); }

// Home anchor for a role, measured from the goal that team defends.
// dir = +1 attacks right (defends left), dir = -1 attacks left.
export function homePosition(team, roleIndex, dir) {
  const r = ROLES[roleIndex];
  const x = dir > 0
    ? PITCH.x + r.depth * PITCH.w
    : PITCH.x + (1 - r.depth) * PITCH.w;
  return { x, y: PITCH.y + r.lane * PITCH.h };
}

function makePlayer(team, roleIndex, dir) {
  const home = homePosition(team, roleIndex, dir);
  return {
    team, roleIndex,
    role: ROLES[roleIndex].role,
    num: ROLES[roleIndex].num,
    pace: ROLES[roleIndex].pace,
    x: home.x, y: home.y, vx: 0, vy: 0,
    homeX: home.x, homeY: home.y,
    face: dir > 0 ? 0 : Math.PI,
    stamina: 1,               // 0..1, drained by sprinting, refilled by jogging
    cooldown: 0,              // tackle / pickup cooldown timer
    dive: 0, diveDir: 0,      // goalkeeper dive animation
    celebrate: 0,             // arms-up timer after a goal
    think: Math.random() * 0.3,
    targetX: home.x, targetY: home.y,
  };
}

export function createMatch() {
  const S = {
    players: [],
    ball: { x: CENTER.x, y: CENTER.y, vx: 0, vy: 0, z: 0, vz: 0, owner: -1, lastTouch: 0, spin: 0 },
    score: [0, 0],
    half: 1,
    clock: 0,                 // real seconds elapsed in this half
    dir: [1, -1],             // attacking direction per team
    phase: 'play',            // play | restart | halftime | fulltime
    phaseTimer: 0,
    banner: { text: '', sub: '', t: 0 },
    confetti: [],
    crowd: 0.25,              // 0 calm .. 1 roaring
    difficulty: 2,            // 1 easy, 2 normal, 3 hard
    charge: { active: false, power: 0 },
    aim: { x: PITCH.x + PITCH.w, y: CENTER.y },
    controlled: 3,            // index of the human-controlled player
    passTarget: -1,           // highlighted receiver for the next pass
    scorer: -1,
    paused: false,
    muted: false,
    scene: null,              // demo scene name when ?scene= is present
    time: 0,                  // global animation clock
    events: [],               // sound cues drained by main.js
    stats: { shots: [0, 0], passes: [0, 0], saves: [0, 0] },
  };
  for (let team = 0; team < 2; team++) {
    for (let i = 0; i < ROLES.length; i++) S.players.push(makePlayer(team, i, S.dir[team]));
  }
  resetKickoff(S, 0, 'KICK OFF');
  S.phase = 'play';
  return S;
}

export function setBanner(S, text, sub = '', seconds = 1.8) {
  S.banner = { text, sub, t: seconds };
}

// Everyone back to formation; the team that conceded (or `team`) takes kickoff.
export function resetKickoff(S, team, bannerText = '') {
  for (const p of S.players) {
    const home = homePosition(p.team, p.roleIndex, S.dir[p.team]);
    p.homeX = home.x; p.homeY = home.y;
    p.x = home.x; p.y = home.y; p.vx = 0; p.vy = 0;
    p.face = S.dir[p.team] > 0 ? 0 : Math.PI;
    p.dive = 0; p.cooldown = 0;
    p.targetX = home.x; p.targetY = home.y;
  }
  const taker = S.players[team * 5 + 3]; // midfielder takes it
  taker.x = CENTER.x - S.dir[team] * 16;
  taker.y = CENTER.y;
  S.ball.x = CENTER.x; S.ball.y = CENTER.y;
  S.ball.vx = 0; S.ball.vy = 0; S.ball.z = 0; S.ball.vz = 0;
  S.ball.owner = team * 5 + 3;
  S.ball.lastTouch = team;
  S.charge.active = false; S.charge.power = 0;
  if (bannerText) setBanner(S, bannerText, `${TEAMS[0].name} ${S.score[0]} — ${S.score[1]} ${TEAMS[1].name}`, 1.6);
}

// Second half: ends swap, stamina partly restored, Harbor kicks off.
export function startSecondHalf(S) {
  S.half = 2;
  S.clock = 0;
  S.dir = [-1, 1];
  for (const p of S.players) p.stamina = clamp(p.stamina + 0.45, 0, 1);
  resetKickoff(S, 1, 'SECOND HALF');
  S.phase = 'restart';
  S.phaseTimer = 1.4;
}

export function endMatch(S) {
  S.phase = 'fulltime';
  S.charge.active = false;
  const [a, b] = S.score;
  const line = a === b ? 'Honours even under the lanterns'
    : `${TEAMS[a > b ? 0 : 1].name} take the night`;
  setBanner(S, 'FULL TIME', line, 999);
  S.crowd = 1;
  S.events.push('whistle', 'whistle', 'whistle', 'cheer');
}

// Display clock: a 90-second half reads as 45 minutes.
export function formatClock(S) {
  const shown = Math.floor((S.half - 1) * 45 * 60 + (S.clock / HALF_SECONDS) * 45 * 60);
  const mm = String(Math.floor(shown / 60)).padStart(2, '0');
  const ss = String(shown % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export function halfLabel(S) {
  if (S.phase === 'fulltime') return 'FULL TIME';
  return S.half === 1 ? '1ST HALF' : '2ND HALF';
}

// ---------------------------------------------------------------- demo scenes
// Deterministic compositions rendered by the real game code, so screenshots
// show exactly what a player sees. ?scene=kickoff|attack|goal|fulltime
export function setupScene(S, name) {
  S.scene = name;
  if (name === 'kickoff') {
    S.score = [0, 0]; S.clock = 0;
    resetKickoff(S, 0, '');
    setBanner(S, '', '', 0);
    S.crowd = 0.45;
    S.controlled = 3;
    S.aim = { x: CENTER.x + 260, y: CENTER.y - 90 };
  } else if (name === 'attack') {
    // Lantern break through on the right: forward on the ball at the edge of
    // the box, shot charging, pass lane to the midfielder highlighted.
    S.score = [2, 1]; S.clock = 62.8;
    resetKickoff(S, 0, '');
    const spot = [
      [150, 375], [430, 250], [455, 505], [820, 520], [985, 345],   // LANTERN
      [1132, 375], [1015, 285], [1035, 470], [905, 215], [640, 420], // HARBOR
    ];
    S.players.forEach((p, i) => { p.x = spot[i][0]; p.y = spot[i][1]; p.face = p.team === 0 ? -0.15 : Math.PI + 0.2; });
    S.ball.x = 1006; S.ball.y = 340; S.ball.owner = 4; S.ball.lastTouch = 0;
    S.controlled = 4;
    S.aim = { x: PITCH.x + PITCH.w, y: CENTER.y - 34 };
    S.passTarget = 3;
    S.charge = { active: true, power: 0.68 };
    S.crowd = 0.75;
    setBanner(S, '', '', 0);
  } else if (name === 'goal') {
    // The ball is in the right-hand net, scorer wheeling away, crowd on its feet.
    S.score = [3, 1]; S.clock = 71.2;
    resetKickoff(S, 0, '');
    const spot = [
      [170, 375], [520, 240], [540, 515], [860, 470], [1045, 300],
      [1108, 428], [980, 300], [1000, 465], [800, 250], [620, 430],
    ];
    S.players.forEach((p, i) => { p.x = spot[i][0]; p.y = spot[i][1]; });
    S.players[4].celebrate = 3; S.players[4].face = Math.PI;
    S.players[3].celebrate = 3;
    S.ball.x = PITCH.x + PITCH.w + 18; S.ball.y = CENTER.y - 26;
    S.ball.owner = -1; S.ball.z = 6;
    S.scorer = 4;
    S.controlled = 4;
    S.crowd = 1;
    setBanner(S, 'GOAL!', 'LANTERN 3 — 1 HARBOR · No. 9 finishes the break', 999);
    spawnConfetti(S, 190);
  } else if (name === 'fulltime') {
    S.score = [3, 2]; S.half = 2; S.clock = HALF_SECONDS;
    S.dir = [-1, 1];
    resetKickoff(S, 1, '');
    const spot = [
      [1130, 375], [985, 240], [1010, 520], [640, 560], [300, 300],
      [150, 375], [320, 500], [285, 235], [1045, 420], [700, 185],
    ];
    S.players.forEach((p, i) => { p.x = spot[i][0]; p.y = spot[i][1]; p.face = p.team === 0 ? Math.PI : 0; });
    S.stats = { shots: [9, 7], passes: [64, 58], saves: [3, 5] };
    S.ball.x = CENTER.x + 60; S.ball.y = CENTER.y + 40; S.ball.owner = -1;
    S.controlled = 3;
    S.crowd = 0.9;
    S.phase = 'fulltime';
    setBanner(S, 'FULL TIME', 'LANTERN take the night', 999);
    spawnConfetti(S, 90);
  }
}

const CONFETTI_COLORS = ['#ffb347', '#ff8a1e', '#12b5a5', '#fff3e0', '#ffd23e', '#7ee8fa'];

export function spawnConfetti(S, count) {
  for (let i = 0; i < count; i++) {
    S.confetti.push({
      x: 120 + Math.random() * (VIEW_W - 240),
      y: -30 + Math.random() * 560,
      vx: -26 + Math.random() * 52,
      vy: 55 + Math.random() * 95,
      rot: Math.random() * Math.PI,
      vr: -3 + Math.random() * 6,
      w: 6 + Math.random() * 7,
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
    });
  }
}

export function updateConfetti(S, dt) {
  for (const c of S.confetti) {
    c.x += (c.vx + Math.sin(S.time * 2.4 + c.rot) * 22) * dt;
    c.y += c.vy * dt;
    c.rot += c.vr * dt;
    if (c.y > VIEW_H + 16) { c.y = -16; c.x = 120 + Math.random() * (VIEW_W - 240); }
  }
}
