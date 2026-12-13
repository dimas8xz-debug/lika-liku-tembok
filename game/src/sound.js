// Tiny WebAudio sound effects, synthesised on the fly — no audio files, nothing to load.
// The context is created on the first user gesture (browser autoplay rules); until then
// every cue is a no-op. M toggles mute.

let ctx = null;
let muted = false;

export function initSound() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
  } catch {
    ctx = null;
  }
}

export function toggleMute() {
  muted = !muted;
  return muted;
}

function tone(freq, start, duration, type = 'sine', volume = 0.16, slideTo = null) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + start;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + duration);
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(volume, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.05);
}

export function playCue(cue) {
  if (!ctx || muted) return;
  if (cue === 'coin') {
    tone(1318, 0, 0.14, 'sine', 0.14);
    tone(1760, 0.06, 0.2, 'sine', 0.12);
  } else if (cue === 'gem') {
    tone(1046, 0, 0.16, 'triangle', 0.16);
    tone(1568, 0.07, 0.22, 'triangle', 0.14);
    tone(2093, 0.14, 0.3, 'sine', 0.1);
  } else if (cue === 'step') {
    tone(180 + Math.random() * 60, 0, 0.05, 'triangle', 0.028, 120);
  } else if (cue === 'bump') {
    tone(110, 0, 0.1, 'sine', 0.07, 70);
  } else if (cue === 'click') {
    tone(880, 0, 0.07, 'triangle', 0.1);
  } else if (cue === 'win') {
    [523, 659, 784, 1046, 784, 1046, 1318].forEach((freq, i) => {
      tone(freq, i * 0.13, 0.34, 'triangle', 0.16);
    });
    tone(1568, 0.95, 0.6, 'sine', 0.12);
  }
}
