import { Haptics, ImpactStyle } from '@capacitor/haptics';

export interface SoundSettings {
  master: number; // 0..1
  sfx: number;    // 0..1
  music: number;  // 0..1
  muted: boolean;
  haptics: boolean;
}

const DEFAULT_SOUND: SoundSettings = {
  master: 0.88,
  sfx: 0.92,
  music: 0.35,
  muted: false,
  haptics: true,
};

// 44-byte silent PCM WAV used to switch iOS Safari / WeChat WKWebView out of ringer-muted Ambient audio session
const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

/**
 * Studio Procedural Foley & Mechanical Audio Synthesizer
 * - iOS/WeChat ringer-switch bypass via AudioSession('playback') + silent HTML5 <audio> unlock
 * - Master soft brickwall DynamicsCompressor + 2.4x output gain for crisp loudness on phone & PC speakers
 * - Subtle 0.16s Porcelain-Tabletop Room Convolver adds authentic physical warmth
 */
class MechanicalAudioEngine {
  private ctx: AudioContext | null = null;
  private masterBus: GainNode | null = null;
  private dryBus: GainNode | null = null;
  private wetBus: GainNode | null = null;
  private silentEl: HTMLAudioElement | null = null;
  private settings: SoundSettings = { ...DEFAULT_SOUND };
  private noiseBuffer: AudioBuffer | null = null;
  private unlockBound = false;
  private iosSessionUnlocked = false;

  constructor() {
    try {
      const saved = localStorage.getItem('cromma_sound_settings');
      if (saved) {
        this.settings = { ...DEFAULT_SOUND, ...(JSON.parse(saved) as Partial<SoundSettings>) };
      }
    } catch {
      // ignore storage errors
    }
    this.bindGestureUnlock();
  }

  /** Must be invoked synchronously inside a click / touchend / keydown user gesture on iOS/WeChat */
  unlockFromGesture(): void {
    if (typeof window === 'undefined' || this.settings.muted) return;

    // 1. iOS 17+ AudioSession API: play sound even when hardware side Silent switch is ON!
    try {
      const nav = navigator as unknown as { audioSession?: { type: string } };
      if (nav.audioSession && nav.audioSession.type !== 'playback') {
        nav.audioSession.type = 'playback';
      }
    } catch {
      // ignore on browsers without AudioSession API
    }

    // 2. Legacy iOS / WeChat WKWebView silent <audio> kick to activate playback channel
    if (!this.iosSessionUnlocked) {
      try {
        if (!this.silentEl) {
          const el = document.createElement('audio');
          el.setAttribute('playsinline', '');
          el.setAttribute('webkit-playsinline', '');
          el.preload = 'auto';
          el.src = SILENT_WAV_DATA_URI;
          el.volume = 0.01;
          this.silentEl = el;
        }
        const p = this.silentEl.play();
        if (p && typeof p.then === 'function') {
          p.then(() => {
            this.iosSessionUnlocked = true;
          }).catch(() => {});
        }
      } catch {
        // ignore
      }
    }

    // 3. Init & resume Web AudioContext + fire synchronous 1-sample WebKit buffer unlock
    const ctx = this.initAudioGraph();
    if (!ctx) return;
    if (ctx.state !== 'running') {
      ctx.resume().catch(() => {});
    }
    try {
      const dummy = ctx.createBuffer(1, 1, ctx.sampleRate);
      const src = ctx.createBufferSource();
      src.buffer = dummy;
      src.connect(ctx.destination);
      src.start(0);
    } catch {
      // ignore
    }
  }

  private bindGestureUnlock(): void {
    if (this.unlockBound || typeof window === 'undefined') return;
    this.unlockBound = true;
    const onGesture = () => {
      this.unlockFromGesture();
      if (this.ctx && this.ctx.state === 'running' && this.iosSessionUnlocked) {
        window.removeEventListener('click', onGesture, true);
        window.removeEventListener('touchend', onGesture, true);
        window.removeEventListener('pointerdown', onGesture, true);
        window.removeEventListener('keydown', onGesture, true);
      }
    };
    // Capture phase ensures audio unlocks BEFORE React button onClick handlers schedule sound!
    window.addEventListener('click', onGesture, true);
    window.addEventListener('touchend', onGesture, true);
    window.addEventListener('pointerdown', onGesture, true);
    window.addEventListener('keydown', onGesture, true);

    // WeChat built-in WebView automatic audio bridge unlock + foreground resume (handles iOS 'interrupted'!)
    document.addEventListener('WeixinJSBridgeReady', () => {
      this.unlockFromGesture();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && this.ctx && this.ctx.state !== 'running' && !this.settings.muted) {
        this.ctx.resume().catch(() => {});
      }
    });
  }

  private initAudioGraph(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      const ctx = new AC();
      this.ctx = ctx;

      // Master soft brickwall limiter: crisp, punchy loudness with zero clipping during 18-chip All-In!
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -3;
      comp.knee.value = 12;
      comp.ratio.value = 10;
      comp.attack.value = 0.002;
      comp.release.value = 0.1;
      comp.connect(ctx.destination);

      const master = ctx.createGain();
      master.gain.value = 2.6;
      master.connect(comp);
      this.masterBus = master;

      const dry = ctx.createGain();
      dry.gain.value = 0.96;
      dry.connect(master);
      this.dryBus = dry;

      // Short subtle tabletop room reflection impulse (0.16s stereo decay)
      try {
        const irLen = Math.floor(ctx.sampleRate * 0.16);
        const irBuf = ctx.createBuffer(2, irLen, ctx.sampleRate);
        for (let ch = 0; ch < 2; ch++) {
          const data = irBuf.getChannelData(ch);
          for (let i = 0; i < irLen; i++) {
            const env = Math.pow(1 - i / irLen, 2.8);
            data[i] = (Math.random() * 2 - 1) * env * 0.35;
          }
        }
        const conv = ctx.createConvolver();
        conv.buffer = irBuf;
        const wetFilter = ctx.createBiquadFilter();
        wetFilter.type = 'lowpass';
        wetFilter.frequency.value = 3400;
        const wet = ctx.createGain();
        wet.gain.value = 0.24;
        conv.connect(wetFilter).connect(wet).connect(master);
        this.wetBus = conv as unknown as GainNode;
      } catch {
        this.wetBus = null;
      }
    }
    if (this.ctx.state !== 'running') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private ensureCtx(): AudioContext | null {
    if (this.settings.muted || this.settings.master <= 0 || this.settings.sfx <= 0) return null;
    return this.initAudioGraph();
  }

  private route(node: AudioNode, withRoom = true): void {
    if (this.dryBus) node.connect(this.dryBus);
    if (withRoom && this.wetBus) node.connect(this.wetBus);
  }

  getSettings(): SoundSettings {
    return { ...this.settings };
  }

  updateSettings(patch: Partial<SoundSettings>): SoundSettings {
    this.settings = { ...this.settings, ...patch };
    try {
      localStorage.setItem('cromma_sound_settings', JSON.stringify(this.settings));
    } catch {
      // ignore
    }
    return this.getSettings();
  }

  private gainLevel(base: number): number {
    return base * this.settings.master * this.settings.sfx;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const len = ctx.sampleRate * 1.5;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
    return buf;
  }

  async haptic(style: 'light' | 'medium' | 'heavy'): Promise<void> {
    if (!this.settings.haptics) return;
    try {
      const map = {
        light: ImpactStyle.Light,
        medium: ImpactStyle.Medium,
        heavy: ImpactStyle.Heavy,
      };
      await Haptics.impact({ style: map[style] });
    } catch {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(style === 'heavy' ? 30 : style === 'medium' ? 14 : 7);
      }
    }
  }

  /** Crisp riveted mechanical switch click (Braun / OP-1 tactile keycap thock!) */
  playKeyClick(pitch = 1): void {
    const ctx = this.ensureCtx();
    void this.haptic('light');
    if (!ctx) return;
    const now = ctx.currentTime;

    // Sharp micro-transient snap (2.5ms filtered impulse)
    const snap = ctx.createBufferSource();
    snap.buffer = this.getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 3400 * pitch;
    bp.Q.value = 2.4;
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(this.gainLevel(0.16), now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.011);
    snap.connect(bp).connect(sg);
    this.route(sg, false);
    snap.start(now);
    snap.stop(now + 0.014);

    // Resonant PBT keycap thock
    const body = ctx.createOscillator();
    const bg = ctx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(310 * pitch, now);
    body.frequency.exponentialRampToValueAtTime(92 * pitch, now + 0.036);
    bg.gain.setValueAtTime(this.gainLevel(0.17), now);
    bg.gain.exponentialRampToValueAtTime(0.001, now + 0.042);
    body.connect(bg);
    this.route(bg, true);
    body.start(now);
    body.stop(now + 0.046);
  }

  /** Precision brass knurled fader detent tick */
  playSliderDetent(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(2800, now);
    osc.frequency.exponentialRampToValueAtTime(1100, now + 0.01);
    g.gain.setValueAtTime(this.gainLevel(0.048), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.012);
    osc.connect(g);
    this.route(g, false);
    osc.start(now);
    osc.stop(now + 0.014);
  }

  /** Mechanical split-flap / odometer drum clack */
  playOdometerTick(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1950;
    filter.Q.value = 3.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(this.gainLevel(0.065), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.016);
    src.connect(filter).connect(g);
    this.route(g, false);
    src.start(now);
    src.stop(now + 0.019);
  }

  /** Suction-cup robotic arm deal + linen cardstock swoosh + porcelain landing pat */
  playCardDeal(delaySec = 0): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delaySec;

    // Gentle precision servo whirr
    const servo = ctx.createOscillator();
    const sg = ctx.createGain();
    servo.type = 'sine';
    servo.frequency.setValueAtTime(340, now);
    servo.frequency.exponentialRampToValueAtTime(520, now + 0.075);
    sg.gain.setValueAtTime(this.gainLevel(0.022), now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    servo.connect(sg);
    this.route(sg, false);
    servo.start(now);
    servo.stop(now + 0.09);

    // Crisp linen cardstock air-slide swoosh
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(980, now);
    filt.frequency.exponentialRampToValueAtTime(2900, now + 0.065);
    filt.Q.value = 1.45;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.001, now);
    ng.gain.linearRampToValueAtTime(this.gainLevel(0.115), now + 0.016);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    noise.connect(filt).connect(ng);
    this.route(ng, true);
    noise.start(now);
    noise.stop(now + 0.09);

    // Subtle soft landing pat on porcelain felt
    const pat = ctx.createOscillator();
    const pg = ctx.createGain();
    pat.type = 'sine';
    pat.frequency.setValueAtTime(165, now + 0.065);
    pat.frequency.exponentialRampToValueAtTime(72, now + 0.098);
    pg.gain.setValueAtTime(this.gainLevel(0.055), now + 0.065);
    pg.gain.exponentialRampToValueAtTime(0.001, now + 0.105);
    pat.connect(pg);
    this.route(pg, true);
    pat.start(now + 0.065);
    pat.stop(now + 0.11);
  }

  /** Crisp 3D cardstock snap-flip (when Hero or Board cards reveal face-up!) */
  playCardFlip(delaySec = 0): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delaySec;

    // Bright papery flick burst
    const flick = ctx.createBufferSource();
    flick.buffer = this.getNoiseBuffer(ctx);
    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(2400, now);
    hp.frequency.exponentialRampToValueAtTime(4800, now + 0.038);
    hp.Q.value = 1.7;
    const fg = ctx.createGain();
    fg.gain.setValueAtTime(this.gainLevel(0.13), now);
    fg.gain.exponentialRampToValueAtTime(0.001, now + 0.048);
    flick.connect(hp).connect(fg);
    this.route(fg, true);
    flick.start(now);
    flick.stop(now + 0.052);

    // Tactile crisp card-snap pop
    const pop = ctx.createOscillator();
    const pg = ctx.createGain();
    pop.type = 'triangle';
    pop.frequency.setValueAtTime(420, now + 0.012);
    pop.frequency.exponentialRampToValueAtTime(118, now + 0.052);
    pg.gain.setValueAtTime(this.gainLevel(0.11), now + 0.012);
    pg.gain.exponentialRampToValueAtTime(0.001, now + 0.058);
    pop.connect(pg);
    this.route(pg, true);
    pop.start(now + 0.012);
    pop.stop(now + 0.062);
  }

  /** Classic Poker Double Knuckle-Knock ("tok-tok" on porcelain/wood table for Check!) */
  playCheckKnock(): void {
    const ctx = this.ensureCtx();
    void this.haptic('light');
    if (!ctx) return;
    const base = ctx.currentTime;
    [0, 0.118].forEach((offset, idx) => {
      const t = base + offset;
      const amp = idx === 0 ? 1.0 : 0.88;

      // Hollow resonant wood/ceramic knuckle thud
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(idx === 0 ? 275 : 295, t);
      osc.frequency.exponentialRampToValueAtTime(108, t + 0.048);
      g.gain.setValueAtTime(this.gainLevel(0.22 * amp), t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.056);
      osc.connect(g);
      this.route(g, true);
      osc.start(t);
      osc.stop(t + 0.062);

      // Subtle finger-tap transient click
      const tap = ctx.createBufferSource();
      tap.buffer = this.getNoiseBuffer(ctx);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 920;
      bp.Q.value = 2.6;
      const tg = ctx.createGain();
      tg.gain.setValueAtTime(this.gainLevel(0.12 * amp), t);
      tg.gain.exponentialRampToValueAtTime(0.001, t + 0.024);
      tap.connect(bp).connect(tg);
      this.route(tg, true);
      tap.start(t);
      tap.stop(t + 0.028);
    });
  }

  /** Authentic Casino Clay-Ceramic Chip Clink (hard stoneware click + 3 inharmonic clay partials!) */
  playChipClink(count = 1): void {
    const ctx = this.ensureCtx();
    void this.haptic(count > 8 ? 'heavy' : 'medium');
    if (!ctx) return;
    const hits = Math.min(18, Math.max(1, count));
    const isCascade = count > 8;

    for (let i = 0; i < hits; i++) {
      const t = ctx.currentTime + i * (isCascade ? 0.024 : 0.042) + Math.random() * 0.012;
      const pitchVar = 0.92 + Math.random() * 0.18;
      const level = this.gainLevel(isCascade ? 0.052 : 0.088);

      // 1) Crisp 3ms stoneware impact click
      const click = ctx.createBufferSource();
      click.buffer = this.getNoiseBuffer(ctx);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 5100 * pitchVar;
      bp.Q.value = 3.2;
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(level * 1.15, t);
      cg.gain.exponentialRampToValueAtTime(0.001, t + 0.014);
      click.connect(bp).connect(cg);
      this.route(cg, true);
      click.start(t);
      click.stop(t + 0.016);

      // 2) Three authentic inharmonic clay-ceramic ring partials
      const partials = [2340, 3680, 5740];
      partials.forEach((f, pIdx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = pIdx === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(f * pitchVar, t);
        const pGain = level * (pIdx === 0 ? 0.72 : pIdx === 1 ? 0.45 : 0.25);
        g.gain.setValueAtTime(pGain, t);
        g.gain.exponentialRampToValueAtTime(0.0006, t + (pIdx === 0 ? 0.058 : 0.042));
        osc.connect(g);
        this.route(g, true);
        osc.start(t);
        osc.stop(t + 0.065);
      });
    }
  }

  /** Dramatic All-In Hydraulic Impact + Cascading Clay-Chip Waterfall! */
  playAllInImpact(): void {
    const ctx = this.ensureCtx();
    void this.haptic('heavy');
    if (!ctx) return;
    const now = ctx.currentTime;

    // Deep sub-bass hydraulic lock drop
    const sub = ctx.createOscillator();
    const sg = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(145, now);
    sub.frequency.exponentialRampToValueAtTime(42, now + 0.24);
    sg.gain.setValueAtTime(this.gainLevel(0.28), now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    sub.connect(sg);
    this.route(sg, true);
    sub.start(now);
    sub.stop(now + 0.3);

    // Pneumatic metallic release hiss
    const hiss = ctx.createBufferSource();
    hiss.buffer = this.getNoiseBuffer(ctx);
    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(3200, now);
    hp.frequency.exponentialRampToValueAtTime(900, now + 0.22);
    hp.Q.value = 1.4;
    const hg = ctx.createGain();
    hg.gain.setValueAtTime(this.gainLevel(0.10), now);
    hg.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    hiss.connect(hp).connect(hg);
    this.route(hg, true);
    hiss.start(now);
    hiss.stop(now + 0.26);

    // Massive 18-chip cascading waterfall
    this.playChipClink(18);
  }

  /** Swirling porcelain chip-sweep when bets collect into pot or award to winner */
  playPotSweep(big = false): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    const slide = ctx.createBufferSource();
    slide.buffer = this.getNoiseBuffer(ctx);
    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(750, now);
    filt.frequency.exponentialRampToValueAtTime(2600, now + 0.26);
    filt.Q.value = 1.6;
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.001, now);
    sg.gain.linearRampToValueAtTime(this.gainLevel(big ? 0.12 : 0.085), now + 0.06);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    slide.connect(filt).connect(sg);
    this.route(sg, true);
    slide.start(now);
    slide.stop(now + 0.36);

    this.playChipClink(big ? 12 : 5);
  }

  /** Signature CrommaCode Prismatic Laser Zap + Crackling Burn Sizzle! */
  playLaserBurn(durationSec = 0.65): void {
    const ctx = this.ensureCtx();
    void this.haptic('medium');
    if (!ctx) return;
    const now = ctx.currentTime;

    // Sharp plasma ignition zap
    const zap = ctx.createOscillator();
    const zg = ctx.createGain();
    zap.type = 'triangle';
    zap.frequency.setValueAtTime(2200, now);
    zap.frequency.exponentialRampToValueAtTime(520, now + 0.055);
    zg.gain.setValueAtTime(this.gainLevel(0.14), now);
    zg.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    zap.connect(zg);
    this.route(zg, true);
    zap.start(now);
    zap.stop(now + 0.065);

    // Harmonic prismatic laser hum
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const lg = ctx.createGain();
    osc1.type = 'sawtooth';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(760, now);
    osc1.frequency.exponentialRampToValueAtTime(270, now + durationSec);
    osc2.frequency.setValueAtTime(1520, now);
    osc2.frequency.exponentialRampToValueAtTime(560, now + durationSec);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2400, now);
    lp.frequency.exponentialRampToValueAtTime(680, now + durationSec);

    lg.gain.setValueAtTime(0.001, now);
    lg.gain.linearRampToValueAtTime(this.gainLevel(0.075), now + 0.035);
    lg.gain.setValueAtTime(this.gainLevel(0.065), now + durationSec * 0.72);
    lg.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

    osc1.connect(lp);
    osc2.connect(lp);
    lp.connect(lg);
    this.route(lg, true);
    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + durationSec + 0.02);
    osc2.stop(now + durationSec + 0.02);

    // High-frequency sparkling paper incineration sizzle
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.value = 4900;
    hp.Q.value = 1.6;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(this.gainLevel(0.068), now + 0.04);
    ng.gain.exponentialRampToValueAtTime(0.001, now + durationSec);
    noise.connect(hp).connect(ng);
    this.route(ng, true);
    noise.start(now);
    noise.stop(now + durationSec);
  }

  /** Authentic Thermal Receipt Stepper Motor Feed + Crisp Paper Tear */
  playReceiptPrint(): void {
    const ctx = this.ensureCtx();
    void this.haptic('light');
    if (!ctx) return;
    const now = ctx.currentTime;

    // 10 crisp filtered stepper micro-clicks (warm dot-matrix feel, zero harsh buzz!)
    const steps = 10;
    for (let i = 0; i < steps; i++) {
      const t = now + i * 0.034;
      const src = ctx.createBufferSource();
      src.buffer = this.getNoiseBuffer(ctx);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1450 + (i % 3) * 260;
      bp.Q.value = 3.5;
      const g = ctx.createGain();
      g.gain.setValueAtTime(this.gainLevel(0.065), t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.022);
      src.connect(bp).connect(g);
      this.route(g, false);
      src.start(t);
      src.stop(t + 0.025);
    }

    // Crisp receipt paper-tear finish ("zzzt-rip!")
    const tearAt = now + steps * 0.034 + 0.02;
    const tear = ctx.createBufferSource();
    tear.buffer = this.getNoiseBuffer(ctx);
    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(2200, tearAt);
    hp.frequency.exponentialRampToValueAtTime(5200, tearAt + 0.07);
    hp.Q.value = 1.3;
    const tg = ctx.createGain();
    tg.gain.setValueAtTime(this.gainLevel(0.085), tearAt);
    tg.gain.exponentialRampToValueAtTime(0.001, tearAt + 0.085);
    tear.connect(hp).connect(tg);
    this.route(tg, true);
    tear.start(tearAt);
    tear.stop(tearAt + 0.09);
  }

  /** Subtle Swiss-watch escapement tick when Hero's online turn clock runs low */
  playUrgentTick(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1680, now);
    osc.frequency.exponentialRampToValueAtTime(840, now + 0.018);
    g.gain.setValueAtTime(this.gainLevel(0.045), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.024);
    osc.connect(g);
    this.route(g, false);
    osc.start(now);
    osc.stop(now + 0.026);
  }

  /** Preview crisp test sequence (key click + card flip + clay chips) from Settings */
  playTestSequence(): void {
    this.unlockFromGesture();
    this.playKeyClick(1.1);
    this.playCardFlip(0.12);
    window.setTimeout(() => this.playChipClink(4), 240);
    window.setTimeout(() => this.playChime(false), 480);
  }

  /** Warm harmonic brass/Rhodes bell on Hero turn OR uplifting major-9 fanfare on win */
  playChime(win = false): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = win ? [523.25, 659.25, 783.99, 987.77, 1174.66] : [659.25, 987.77];
    notes.forEach((freq, idx) => {
      const t = now + idx * (win ? 0.072 : 0.085);
      const osc = ctx.createOscillator();
      const overtone = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      overtone.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      overtone.frequency.setValueAtTime(freq * 2, t);

      const og = ctx.createGain();
      og.gain.value = 0.14;
      overtone.connect(og).connect(g);
      osc.connect(g);

      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(this.gainLevel(win ? 0.082 : 0.068), t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0008, t + (win ? 0.42 : 0.26));
      this.route(g, true);
      osc.start(t);
      overtone.start(t);
      osc.stop(t + (win ? 0.45 : 0.28));
      overtone.stop(t + (win ? 0.45 : 0.28));
    });
  }
}

export const mechAudio = new MechanicalAudioEngine();
