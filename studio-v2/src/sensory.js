/**
 * sensory.js — Volume, Voice, Calm Mode, lighting mood, and prefers-reduced-motion.
 * No timers: audio uses Web Audio parameter automation and the browser's audio clock.
 */

export const MOODS = Object.freeze([
  { id: 'golden-hour', label: 'Golden Hour', hint: 'Warm low sun, soft beams, and glowing windows' },
  { id: 'soft-overcast', label: 'Soft Overcast', hint: 'Even misty light with gentle valley fog' },
  { id: 'cozy-dusk', label: 'Cozy Dusk', hint: 'Deep blue evening with warm cabin and lantern glow' },
]);

const STORAGE_KEY = 'ridge-builder-sensory-v2';
const VALID_MOODS = new Set(MOODS.map((mood) => mood.id));
const LEGACY_MOODS = Object.freeze({
  sunlit: 'golden-hour',
  golden: 'golden-hour',
  dusk: 'cozy-dusk',
});

const CHIMES = Object.freeze({
  snap: [
    { f: 523.25, at: 0, dur: 0.5, level: 0.7 },
    { f: 783.99, at: 0.07, dur: 0.55, level: 0.45 },
  ],
  complete: [
    { f: 523.25, at: 0, dur: 0.7, level: 0.65 },
    { f: 659.25, at: 0.09, dur: 0.7, level: 0.6 },
    { f: 783.99, at: 0.18, dur: 0.8, level: 0.55 },
    { f: 1046.5, at: 0.3, dur: 0.95, level: 0.42 },
  ],
  undo: [
    { f: 392.0, at: 0, dur: 0.45, level: 0.5 },
    { f: 329.63, at: 0.06, dur: 0.5, level: 0.4 },
  ],
  reset: [
    { f: 440.0, at: 0, dur: 0.55, level: 0.4 },
    { f: 329.63, at: 0.1, dur: 0.65, level: 0.35 },
  ],
});

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function loadState() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function makeNoiseBuffer(ctx, seconds, brown = false) {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < length; i += 1) {
    const white = Math.random() * 2 - 1;
    if (brown) {
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.4;
    } else {
      data[i] = white * 0.72;
    }
  }
  return buffer;
}

export class SensoryController {
  constructor({ onChange = () => {}, onMood = () => {} } = {}) {
    const saved = loadState();
    const savedMood = LEGACY_MOODS[saved.mood] || saved.mood;
    this.onChange = onChange;
    this.onMood = onMood;
    this.state = {
      sound: Boolean(saved.sound),
      volume: Number.isFinite(saved.volume) ? clamp(saved.volume, 0, 1) : 0.6,
      voice: Boolean(saved.voice),
      calm: Boolean(saved.calm),
      mood: VALID_MOODS.has(savedMood) ? savedMood : 'golden-hour',
    };
    this.voiceSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;
    this.motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.reducedMotion = this.motionQuery.matches;
    this.audio = null;
    // Always arm the first-gesture unlock so iPad Safari can start Web Audio
    // immediately even when Sound begins off and is toggled on later.
    this.needsUnlock = true;

    this._handleMotionChange = (event) => {
      this.reducedMotion = event.matches;
      this._applyRoot();
      this._emit();
    };
    this.motionQuery.addEventListener('change', this._handleMotionChange);

    this._handleUnlock = () => {
      this.needsUnlock = false;
      this._removeUnlockListeners();
      const audio = this._ensureAudio();
      if (!audio) return;
      audio.ctx.resume().then(() => this._syncAudio()).catch(() => {
        this.needsUnlock = true;
        this._armUnlock();
      });
    };

    this._applyRoot();
    if (this.needsUnlock) this._armUnlock();
  }

  get motionScale() {
    if (this.reducedMotion) return 0;
    return this.state.calm ? 0.5 : 1;
  }

  snapshot() {
    return {
      ...this.state,
      reducedMotion: this.reducedMotion,
      voiceSupported: this.voiceSupported,
    };
  }

  set(key, value) {
    if (key === 'sound') this.setSound(value);
    else if (key === 'volume') this.setVolume(value);
    else if (key === 'voice') this.setVoice(value);
    else if (key === 'calm') this.setCalm(value);
    else if (key === 'mood') this.setMood(value);
  }

  toggle(key) {
    if (key === 'volume' || key === 'mood') return;
    this.set(key, !this.state[key]);
  }

  setSound(on) {
    this.state.sound = Boolean(on);
    if (this.state.sound) {
      const audio = this._ensureAudio();
      if (audio) {
        this.needsUnlock = false;
        this._removeUnlockListeners();
        audio.ctx.resume().then(() => this._syncAudio()).catch(() => {
          this.needsUnlock = true;
          this._armUnlock();
        });
      }
    } else {
      this._syncAudio();
      if (this.audio) this.audio.ctx.suspend().catch(() => {});
    }
    this._commit();
  }

  setVolume(value) {
    const numeric = Number(value);
    this.state.volume = Number.isFinite(numeric) ? clamp(Math.round(numeric * 100) / 100, 0, 1) : 0.6;
    this._commit();
  }

  setVoice(on) {
    this.state.voice = Boolean(on) && this.voiceSupported;
    if (!this.state.voice) this.stopSpeaking();
    this._commit();
  }

  setCalm(on) {
    this.state.calm = Boolean(on);
    this._commit();
  }

  setMood(id) {
    if (!VALID_MOODS.has(id)) return;
    this.state.mood = id;
    this._commit();
    this.onMood(id);
  }

  cycleMood() {
    const index = MOODS.findIndex((mood) => mood.id === this.state.mood);
    this.setMood(MOODS[(index + 1) % MOODS.length].id);
  }

  speak(text) {
    if (!this.state.voice || !this.voiceSupported || !text) return;
    const synth = window.speechSynthesis;
    try {
      synth.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'en-US';
      utterance.rate = this.state.calm ? 0.86 : 0.96;
      utterance.pitch = 1.02;
      utterance.volume = clamp(this.state.volume + 0.1, 0, 1);
      const voices = synth.getVoices();
      const preferred = voices.find((voice) => /^en(-|_)(US|GB)/i.test(voice.lang) && /samantha|aria|jenny|google us english|female/i.test(voice.name))
        || voices.find((voice) => /^en(-|_)(US|GB)/i.test(voice.lang))
        || voices.find((voice) => /^en/i.test(voice.lang));
      if (preferred) utterance.voice = preferred;
      synth.speak(utterance);
    } catch {
      // Speech is an enhancement; captions always remain visible.
    }
  }

  stopSpeaking() {
    if (!this.voiceSupported) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore unsupported cancel implementations.
    }
  }

  chime(kind = 'snap') {
    if (!this.state.sound || !this.audio) return;
    const { ctx, master } = this.audio;
    if (ctx.state !== 'running') return;
    const notes = CHIMES[kind] || CHIMES.snap;
    const scale = this.state.volume * (this.state.calm ? 0.5 : 0.85);
    if (scale <= 0.001) return;
    const base = ctx.currentTime;
    for (const note of notes) {
      const start = base + note.at;
      const oscillator = ctx.createOscillator();
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(note.f, start);
      const envelope = ctx.createGain();
      const peak = Math.max(0.0002, 0.115 * note.level * scale);
      envelope.gain.setValueAtTime(0.0001, start);
      envelope.gain.exponentialRampToValueAtTime(peak, start + 0.018);
      envelope.gain.exponentialRampToValueAtTime(0.0001, start + note.dur);
      oscillator.connect(envelope);
      envelope.connect(master);
      oscillator.start(start);
      oscillator.stop(start + note.dur + 0.04);
    }
  }

  /**
   * Gentle tactile place sound: a soft filtered noise tap plus a low wood/stone body.
   * Built entirely from Web Audio scheduling (no timers).
   */
  snap(material = 'stone') {
    if (!this.state.sound || !this.audio) return;
    const { ctx, master, snapNoise } = this.audio;
    if (ctx.state !== 'running') return;
    const scale = this.state.volume * (this.state.calm ? 0.5 : 0.85);
    if (scale <= 0.001) return;
    const wood = material === 'wood';
    const now = ctx.currentTime;

    const source = ctx.createBufferSource();
    source.buffer = snapNoise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(wood ? 540 : 1180, now);
    filter.Q.value = wood ? 1.15 : 0.85;
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.0001, now);
    noiseGain.gain.exponentialRampToValueAtTime((wood ? 0.13 : 0.1) * scale, now + 0.008);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + (wood ? 0.1 : 0.075));
    source.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(master);
    source.start(now);
    source.stop(now + 0.13);

    const body = ctx.createOscillator();
    body.type = 'sine';
    const baseFrequency = wood ? 142 : 188;
    body.frequency.setValueAtTime(baseFrequency, now);
    body.frequency.exponentialRampToValueAtTime(baseFrequency * 0.62, now + 0.13);
    const bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(0.0001, now);
    bodyGain.gain.exponentialRampToValueAtTime((wood ? 0.15 : 0.115) * scale, now + 0.012);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + (wood ? 0.18 : 0.15));
    body.connect(bodyGain);
    bodyGain.connect(master);
    body.start(now);
    body.stop(now + 0.2);
  }

  _ensureAudio() {
    if (this.audio) return this.audio;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      const ctx = new AudioCtx();
      const master = ctx.createGain();
      master.gain.value = 0;
      master.connect(ctx.destination);

      const ambient = ctx.createGain();
      ambient.gain.value = this.state.calm ? 0.62 : 1;
      ambient.connect(master);

      const white = makeNoiseBuffer(ctx, 4.2, false);
      const brown = makeNoiseBuffer(ctx, 5.2, true);

      const addNoiseLayer = (buffer, filterType, frequency, q, gainValue, offset = 0) => {
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        source.loopStart = 0;
        source.loopEnd = buffer.duration;
        const filter = ctx.createBiquadFilter();
        filter.type = filterType;
        filter.frequency.value = frequency;
        filter.Q.value = q;
        const gain = ctx.createGain();
        gain.gain.value = gainValue;
        source.connect(filter);
        filter.connect(gain);
        gain.connect(ambient);
        source.start(0, offset % buffer.duration);
        return gain;
      };

      // Soft creek water: a band of bright water plus a low rounded body.
      addNoiseLayer(white, 'bandpass', 1050, 0.55, 0.095);
      addNoiseLayer(white, 'bandpass', 430, 0.4, 0.065, 1.3);
      // Airy leaves high in the conifers.
      addNoiseLayer(white, 'bandpass', 3600, 0.5, 0.009, 2.1);
      // Slow breeze with a gentle Web Audio LFO (no JavaScript timer).
      const breezeGain = addNoiseLayer(brown, 'lowpass', 260, 0.3, 0.055, 0.7);
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.07;
      const lfoDepth = ctx.createGain();
      lfoDepth.gain.value = 0.018;
      lfo.connect(lfoDepth);
      lfoDepth.connect(breezeGain.gain);
      lfo.start();

      this.audio = { ctx, master, ambient, snapNoise: makeNoiseBuffer(ctx, 0.18, false) };
      return this.audio;
    } catch {
      return null;
    }
  }

  _syncAudio() {
    if (!this.audio) return;
    const { ctx, master, ambient } = this.audio;
    const now = ctx.currentTime;
    const target = this.state.sound ? this.state.volume * (this.state.calm ? 0.5 : 0.62) : 0;
    master.gain.cancelScheduledValues(now);
    master.gain.setTargetAtTime(target, now, 0.07);
    ambient.gain.setTargetAtTime(this.state.calm ? 0.62 : 1, now, 0.15);
  }

  _armUnlock() {
    window.addEventListener('pointerdown', this._handleUnlock, { once: true, passive: true });
    window.addEventListener('touchstart', this._handleUnlock, { once: true, passive: true });
    window.addEventListener('touchend', this._handleUnlock, { once: true, passive: true });
    window.addEventListener('keydown', this._handleUnlock, { once: true });
  }

  _removeUnlockListeners() {
    window.removeEventListener('pointerdown', this._handleUnlock);
    window.removeEventListener('touchstart', this._handleUnlock);
    window.removeEventListener('touchend', this._handleUnlock);
    window.removeEventListener('keydown', this._handleUnlock);
  }

  _applyRoot() {
    const root = document.documentElement;
    root.dataset.calm = String(this.state.calm);
    root.dataset.mood = this.state.mood;
    root.dataset.reducedMotion = String(this.reducedMotion);
  }

  _save() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // Private browsing or blocked storage: settings still work for this visit.
    }
  }

  _commit() {
    this._save();
    this._applyRoot();
    this._syncAudio();
    this._emit();
  }

  _emit() {
    this.onChange(this.snapshot());
  }
}
