/**
 * Procedural Web Audio foley & winter celesta soundscape.
 * Pure client-side synthesis (zero external MP3 dependencies, instant zero-latency playback).
 */

let ctx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AC =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  if (!ctx) ctx = new AC();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

/** Soft silken satin ribbon un-cinching swish */
export function playRibbonUntie() {
  const audio = getAudioContext();
  if (!audio) return;
  const dur = 0.85;
  const len = Math.floor(audio.sampleRate * dur);
  const buffer = audio.createBuffer(1, len, audio.sampleRate);
  const data = buffer.getChannelData(0);

  // Smooth pink-ish filtered whisper envelope
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  for (let i = 0; i < len; i++) {
    const t = i / len;
    const white = Math.random() * 2 - 1;
    b0 = 0.997 * b0 + white * 0.029;
    b1 = 0.985 * b1 + white * 0.032;
    b2 = 0.95 * b2 + white * 0.048;
    const pink = b0 + b1 + b2 + white * 0.015;
    const env = Math.sin(Math.pow(t, 0.72) * Math.PI) * (1 - t * 0.25);
    data[i] = pink * env;
  }

  const src = audio.createBufferSource();
  src.buffer = buffer;

  const filter = audio.createBiquadFilter();
  filter.type = "bandpass";
  filter.Q.value = 1.6;
  filter.frequency.setValueAtTime(780, audio.currentTime);
  filter.frequency.exponentialRampToValueAtTime(2200, audio.currentTime + dur * 0.65);
  filter.frequency.exponentialRampToValueAtTime(1150, audio.currentTime + dur);

  const gain = audio.createGain();
  gain.gain.setValueAtTime(0.001, audio.currentTime);
  gain.gain.linearRampToValueAtTime(0.08, audio.currentTime + 0.16);
  gain.gain.exponentialRampToValueAtTime(0.0005, audio.currentTime + dur);

  src.connect(filter).connect(gain).connect(audio.destination);
  src.start();
}

/** Subtle warm hollow rigid-box lid lift + airy tissue whisper */
export function playLidLift() {
  const audio = getAudioContext();
  if (!audio) return;
  const now = audio.currentTime;

  // Soft warm resonant body thrum
  const osc = audio.createOscillator();
  const oGain = audio.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(135, now);
  osc.frequency.exponentialRampToValueAtTime(210, now + 0.32);
  oGain.gain.setValueAtTime(0.0001, now);
  oGain.gain.linearRampToValueAtTime(0.025, now + 0.06);
  oGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
  osc.connect(oGain).connect(audio.destination);
  osc.start(now);
  osc.stop(now + 0.45);

  // Delicate silk tissue paper rustle
  const dur = 0.62;
  const len = Math.floor(audio.sampleRate * dur);
  const buffer = audio.createBuffer(1, len, audio.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) {
    const t = i / len;
    const env = Math.sin(t * Math.PI) * (0.65 + 0.35 * Math.sin(t * Math.PI * 5));
    data[i] = (Math.random() * 2 - 1) * env * 0.25;
  }
  const src = audio.createBufferSource();
  src.buffer = buffer;
  const hp = audio.createBiquadFilter();
  hp.type = "bandpass";
  hp.frequency.setValueAtTime(2400, now + 0.08);
  hp.frequency.exponentialRampToValueAtTime(3900, now + 0.68);
  hp.Q.value = 1.4;
  const nGain = audio.createGain();
  nGain.gain.value = 0.032;
  src.connect(hp).connect(nGain).connect(audio.destination);
  src.start(now + 0.08);
}

/** Crisp double-stage cotton paper fold opening sound */
export function playPaperUnfold() {
  const audio = getAudioContext();
  if (!audio) return;
  const now = audio.currentTime;

  [0, 0.28].forEach((offset, idx) => {
    const dur = 0.32;
    const len = Math.floor(audio.sampleRate * dur);
    const buffer = audio.createBuffer(1, len, audio.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const t = i / len;
      const env = Math.pow(Math.sin(t * Math.PI), 1.4);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const src = audio.createBufferSource();
    src.buffer = buffer;

    const filter = audio.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(idx === 0 ? 1550 : 1900, now + offset);
    filter.frequency.exponentialRampToValueAtTime(idx === 0 ? 3100 : 3500, now + offset + dur);
    filter.Q.value = 1.8;

    const gain = audio.createGain();
    gain.gain.value = 0.034;

    src.connect(filter).connect(gain).connect(audio.destination);
    src.start(now + offset);
  });
}

/** Ethereal winter music-box / celesta arpeggio when the letter blooms open */
export function playWinterChime() {
  const audio = getAudioContext();
  if (!audio) return;
  const now = audio.currentTime;

  // Warm Dmaj9 winter chord arpeggio: D5, F#5, A5, C#6, E6, A6
  const notes = [587.33, 739.99, 880.0, 1108.73, 1318.51, 1760.0];
  notes.forEach((freq, i) => {
    const start = now + i * 0.135;

    // Fundamental celesta tone
    const osc1 = audio.createOscillator();
    osc1.type = "sine";
    osc1.frequency.setValueAtTime(freq, start);

    // Subtle bell-like 2nd harmonic shimmer
    const osc2 = audio.createOscillator();
    osc2.type = "triangle";
    osc2.frequency.setValueAtTime(freq * 2, start);

    const g1 = audio.createGain();
    g1.gain.setValueAtTime(0.0001, start);
    g1.gain.exponentialRampToValueAtTime(0.034 - i * 0.0028, start + 0.022);
    g1.gain.exponentialRampToValueAtTime(0.0001, start + 2.2);

    const g2 = audio.createGain();
    g2.gain.setValueAtTime(0.0001, start);
    g2.gain.exponentialRampToValueAtTime(0.008, start + 0.012);
    g2.gain.exponentialRampToValueAtTime(0.0001, start + 0.55);

    osc1.connect(g1).connect(audio.destination);
    osc2.connect(g2).connect(audio.destination);

    osc1.start(start);
    osc2.start(start);
    osc1.stop(start + 2.3);
    osc2.stop(start + 0.65);
  });
}

/** Soft reverse chime when re-wrapping the gift to replay */
export function playCloseWrap() {
  const audio = getAudioContext();
  if (!audio) return;
  const now = audio.currentTime;
  const notes = [880.0, 739.99, 587.33];
  notes.forEach((freq, i) => {
    const start = now + i * 0.08;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.022, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.7);
    osc.connect(gain).connect(audio.destination);
    osc.start(start);
    osc.stop(start + 0.75);
  });
}
