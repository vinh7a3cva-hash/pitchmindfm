import { SOUNDTRACK_LIST, type SoundtrackItem } from '../data/soundtracks';

/**
 * Built-in Zero-Dependency Web Audio Stadium/Menu Groove Synthesizer.
 * Generates upbeat, copyright-free electronic/indie menu loops matched to
 * each eFootball 26/27 track's BPM & tonality for instant offline playback.
 */
class BgmSynthEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private timer: number | null = null;
  private step = 0;
  private playing = false;
  private volume = 0.28;
  private trackIdx = 0;
  private listeners = new Set<() => void>();

  constructor() {
    try {
      const savedVol = Number(window.localStorage.getItem('pm_bgm_vol'));
      if (Number.isFinite(savedVol) && savedVol >= 0 && savedVol <= 1) {
        this.volume = savedVol;
      }
    } catch {
      // ignore storage errors
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      this.ctx = new Ctx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private notify() {
    for (const fn of this.listeners) fn();
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  getState() {
    return {
      playing: this.playing,
      volume: this.volume,
      track: SOUNDTRACK_LIST[this.trackIdx] ?? SOUNDTRACK_LIST[0],
      trackIdx: this.trackIdx,
    };
  }

  setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.04);
    }
    try {
      window.localStorage.setItem('pm_bgm_vol', String(this.volume));
    } catch {
      // ignore
    }
    this.notify();
  }

  selectTrack(trackId: string, autoPlay = true) {
    const idx = SOUNDTRACK_LIST.findIndex((t) => t.id === trackId);
    if (idx < 0) return;
    this.trackIdx = idx;
    this.step = 0;
    if (autoPlay) {
      this.startLoop();
    } else if (this.playing) {
      this.startLoop();
    }
    this.notify();
  }

  nextTrack(shuffle = false) {
    if (shuffle) {
      this.trackIdx = Math.floor(Math.random() * SOUNDTRACK_LIST.length);
    } else {
      this.trackIdx = (this.trackIdx + 1) % SOUNDTRACK_LIST.length;
    }
    this.step = 0;
    if (this.playing) this.startLoop();
    this.notify();
  }

  prevTrack() {
    this.trackIdx = (this.trackIdx - 1 + SOUNDTRACK_LIST.length) % SOUNDTRACK_LIST.length;
    this.step = 0;
    if (this.playing) this.startLoop();
    this.notify();
  }

  togglePlay() {
    if (this.playing) this.pause();
    else this.startLoop();
  }

  pause() {
    this.playing = false;
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
    this.notify();
  }

  private startLoop() {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
    this.playing = true;
    const track = SOUNDTRACK_LIST[this.trackIdx] ?? SOUNDTRACK_LIST[0];
    const stepMs = Math.round((60 / track.bpm / 2) * 1000); // eighth-note pulse

    this.playStep(track, this.step++);
    this.timer = window.setInterval(() => {
      if (!this.playing) return;
      const current = SOUNDTRACK_LIST[this.trackIdx] ?? SOUNDTRACK_LIST[0];
      this.playStep(current, this.step++);
    }, stepMs);
    this.notify();
  }

  private playStep(track: SoundtrackItem, stepNum: number) {
    const ctx = this.ctx;
    const out = this.masterGain;
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    const barStep = stepNum % 32;

    // Deterministic root pitch per track (C3..A3)
    let seed = 0;
    for (let i = 0; i < track.id.length; i++) seed = (seed * 31 + track.id.charCodeAt(i)) % 997;
    const rootMidi = 48 + (seed % 7);
    const progression = track.scale === 'major' ? [0, 7, 9, 5] : [0, 3, 7, 5];
    const chordIdx = Math.floor(barStep / 8) % progression.length;
    const chordRoot = rootMidi + progression[chordIdx];

    const midiToHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

    // 1. Soft punchy Kick on beats 0, 4 (and syncopated 6 for Afrobeats/Electro)
    const inBar = barStep % 8;
    if (inBar === 0 || inBar === 4 || (track.genre === 'Afrobeats' && inBar === 6)) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(115, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.11);
      g.gain.setValueAtTime(0.45, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.connect(g).connect(out);
      osc.start(now);
      osc.stop(now + 0.15);
    }

    // 2. Crisp Hi-Hat on off-beats
    if (inBar % 2 === 1) {
      const bufSize = Math.floor(ctx.sampleRate * 0.03);
      const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / bufSize);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 6500;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.09, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
      src.connect(hp).connect(g).connect(out);
      src.start(now);
    }

    // 3. Warm Synth Bassline
    if (inBar === 0 || inBar === 3 || inBar === 6) {
      const osc = ctx.createOscillator();
      const flt = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(midiToHz(chordRoot - 12), now);
      flt.type = 'lowpass';
      flt.frequency.value = 340;
      g.gain.setValueAtTime(0.28, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(flt).connect(g).connect(out);
      osc.start(now);
      osc.stop(now + 0.26);
    }

    // 4. Shimmering Rhodes / Stadium Pad Chord on bar start
    if (inBar === 0) {
      const third = track.scale === 'major' ? 4 : 3;
      const notes = [chordRoot + 12, chordRoot + 12 + third, chordRoot + 19];
      for (const n of notes) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(midiToHz(n), now);
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.085, now + 0.06);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
        osc.connect(g).connect(out);
        osc.start(now);
        osc.stop(now + 0.95);
      }
    }

    // 5. Melodic Arp Pluck
    if (inBar === 2 || inBar === 5 || inBar === 7) {
      const arpOffsets = track.scale === 'major' ? [12, 16, 19, 24] : [12, 15, 19, 22];
      const note = chordRoot + arpOffsets[(stepNum + seed) % arpOffsets.length];
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(midiToHz(note), now);
      g.gain.setValueAtTime(0.075, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(g).connect(out);
      osc.start(now);
      osc.stop(now + 0.2);
    }
  }
}

export const bgmEngine = new BgmSynthEngine();
