// Lantern League — synthesized crowd and match audio (WebAudio, no assets).
// One job: make the little stadium sound alive. Starts on first gesture.

export function createAudio() {
  let ctx = null;
  let master = null;
  let ambienceGain = null;
  let muted = false;

  function noiseBuffer(seconds) {
    const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  function startAmbience() {
    // A soft wash of crowd murmur under everything.
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(2.5);
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 520;
    filter.Q.value = 0.45;
    ambienceGain = ctx.createGain();
    ambienceGain.gain.value = 0.035;
    src.connect(filter).connect(ambienceGain).connect(master);
    src.start();
  }

  function ensureStarted() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.9;
    master.connect(ctx.destination);
    startAmbience();
  }

  function whistleBlast() {
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.value = 2350;
    const warble = ctx.createOscillator();
    warble.frequency.value = 38;
    const warbleGain = ctx.createGain();
    warbleGain.gain.value = 260;
    warble.connect(warbleGain).connect(osc.frequency);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.055, t + 0.02);
    gain.gain.setValueAtTime(0.055, t + 0.24);
    gain.gain.linearRampToValueAtTime(0, t + 0.34);
    osc.connect(gain).connect(master);
    osc.start(t); warble.start(t);
    osc.stop(t + 0.38); warble.stop(t + 0.38);
  }

  function kickThump() {
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150, t);
    osc.frequency.exponentialRampToValueAtTime(48, t + 0.11);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.32, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    osc.connect(gain).connect(master);
    osc.start(t); osc.stop(t + 0.15);
  }

  function postClang() {
    if (!ctx) return;
    const t = ctx.currentTime;
    for (const freq of [1180, 1760]) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.09, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
      osc.connect(gain).connect(master);
      osc.start(t); osc.stop(t + 0.52);
    }
  }

  // The roar: filtered noise swelling up and settling back to a murmur.
  function crowdCelebrate() {
    if (!ctx) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(2.8);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 0.35;
    filter.frequency.setValueAtTime(650, t);
    filter.frequency.linearRampToValueAtTime(1050, t + 0.35);
    filter.frequency.linearRampToValueAtTime(560, t + 2.4);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.exponentialRampToValueAtTime(0.42, t + 0.22);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 2.7);
    src.connect(filter).connect(gain).connect(master);
    src.start(t); src.stop(t + 2.85);
    if (ambienceGain) {
      ambienceGain.gain.cancelScheduledValues(t);
      ambienceGain.gain.setValueAtTime(0.11, t);
      ambienceGain.gain.linearRampToValueAtTime(0.035, t + 3.2);
    }
  }

  return {
    ensureStarted,
    play(name) {
      if (!ctx || muted) return;
      if (name === 'whistle') whistleBlast();
      else if (name === 'kick') kickThump();
      else if (name === 'post') { postClang(); crowdCelebrate(); }
      else if (name === 'cheer') crowdCelebrate();
    },
    setMuted(value) {
      muted = value;
      if (master) master.gain.value = muted ? 0 : 0.9;
    },
    isMuted() { return muted; },
  };
}

// Crowd excitement cools toward a background murmur between big moments.
export function coolCrowd(S, dt) {
  const floor = S.phase === 'fulltime' ? 0.55 : 0.25;
  S.crowd += (floor - S.crowd) * Math.min(1, dt * 0.16);
}
