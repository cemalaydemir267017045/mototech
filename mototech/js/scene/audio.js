// Procedural Web Audio API motorcycle engine synthesizer tailored per cylinder architecture

export class EngineAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.osc1 = null;
    this.osc2 = null;
    this.osc3 = null;
    this.filter = null;
    this.lfo = null;
    this.lfoGain = null;
    this.synthBus = null;
    this.sampleBus = null;
    this.sampleSource = null;
    this.sampleBuffer = null;
    this.sampleUrl = null;
    this.sampleLoadId = 0;
    this.sampleCache = new Map();
    this.running = false;
    this.profile = 'v4';
  }

  init() {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.0;
    this.master.connect(this.ctx.destination);

    this.synthBus = this.ctx.createGain();
    this.synthBus.gain.value = 1;
    this.synthBus.connect(this.master);
    this.sampleBus = this.ctx.createGain();
    this.sampleBus.gain.value = 0;
    this.sampleBus.connect(this.master);

    this.filter = this.ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 420;
    this.filter.Q.value = 2.8;
    this.filter.connect(this.synthBus);

    this.osc1 = this.ctx.createOscillator();
    this.osc2 = this.ctx.createOscillator();
    this.osc3 = this.ctx.createOscillator();
    const g1 = this.ctx.createGain();
    const g2 = this.ctx.createGain();
    const g3 = this.ctx.createGain();
    g1.gain.value = 0.52;
    g2.gain.value = 0.34;
    g3.gain.value = 0.22;

    this.osc1.connect(g1).connect(this.filter);
    this.osc2.connect(g2).connect(this.filter);
    this.osc3.connect(g3).connect(this.filter);

    this.lfo = this.ctx.createOscillator();
    this.lfoGain = this.ctx.createGain();
    this.lfo.frequency.value = 18;
    this.lfoGain.gain.value = 16;
    this.lfo.connect(this.lfoGain).connect(this.filter.frequency);

    this.osc1.start();
    this.osc2.start();
    this.osc3.start();
    this.lfo.start();
  }

  setProfile(profile) {
    this.profile = profile;
    if (!this.osc1) return;
    if (profile === 'electric') {
      this.osc1.type = 'sine';
      this.osc2.type = 'triangle';
      this.osc3.type = 'sine';
      this.filter.Q.value = 4.2;
    } else if (profile === 'vtwin' || profile === 'boxer' || profile === 'ptwin') {
      this.osc1.type = 'sawtooth';
      this.osc2.type = 'square';
      this.osc3.type = 'triangle';
      this.filter.Q.value = 1.9;
    } else {
      this.osc1.type = 'sawtooth';
      this.osc2.type = 'sawtooth';
      this.osc3.type = 'triangle';
      this.filter.Q.value = 3.2;
    }
  }

  setSound(url) {
    const nextUrl = url || null;
    if (nextUrl === this.sampleUrl) return;
    this.sampleUrl = nextUrl;
    const loadId = ++this.sampleLoadId;
    if (this.sampleSource) {
      try { this.sampleSource.stop(); } catch {}
      this.sampleSource = null;
    }
    this.sampleBuffer = null;
    if (this.synthBus && this.sampleBus) {
      const now = this.ctx?.currentTime || 0;
      this.synthBus.gain.setTargetAtTime(1, now, 0.05);
      this.sampleBus.gain.setTargetAtTime(0, now, 0.05);
    }
    if (!this.ctx || !nextUrl) {
      return;
    }

    const cached = this.sampleCache.get(nextUrl);
    if (cached) {
      this.sampleBuffer = cached;
      if (this.running) this.activateSample();
      return;
    }

    fetch(nextUrl)
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.arrayBuffer();
      })
      .then((data) => this.ctx.decodeAudioData(data))
      .then((buffer) => {
        if (loadId !== this.sampleLoadId) return;
        this.sampleBuffer = buffer;
        this.sampleCache.set(nextUrl, buffer);
        if (this.running) this.activateSample();
      })
      .catch((error) => {
        if (loadId !== this.sampleLoadId) return;
        console.warn(`Engine sound could not be loaded: ${nextUrl}`, error);
        this.sampleUrl = null;
        if (this.running) {
          this.synthBus.gain.setTargetAtTime(1, this.ctx.currentTime, 0.05);
          this.sampleBus.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
        }
      });
  }

  activateSample() {
    if (!this.ctx || !this.sampleBuffer || !this.running) return;
    if (this.sampleSource) {
      try { this.sampleSource.stop(); } catch {}
    }
    const source = this.ctx.createBufferSource();
    source.buffer = this.sampleBuffer;
    source.loop = true;
    source.connect(this.sampleBus);
    source.start();
    this.sampleSource = source;
    const now = this.ctx.currentTime;
    this.synthBus.gain.setTargetAtTime(0, now, 0.06);
    this.sampleBus.gain.setTargetAtTime(0.42, now, 0.06);
    this.master.gain.setTargetAtTime(0.72, now, 0.08);
  }

  start(profile, soundUrl) {
    this.init();
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();
    this.setProfile(profile || this.profile);
    this.setSound(soundUrl);
    this.running = true;
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.synthBus.gain.setTargetAtTime(this.sampleBuffer ? 0 : 1, now, 0.04);
    this.sampleBus.gain.setTargetAtTime(this.sampleBuffer ? 0.42 : 0, now, 0.04);
    this.master.gain.setTargetAtTime(this.sampleBuffer ? 0.72 : 0.085, now, 0.14);
    if (this.sampleBuffer) this.activateSample();
  }

  stop() {
    this.running = false;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(0.0, now, 0.18);
    if (this.sampleSource) {
      const source = this.sampleSource;
      this.sampleSource = null;
      setTimeout(() => { try { source.stop(); } catch {} }, 220);
    }
  }

  update(rpm, maxRpm = 12000) {
    if (!this.ctx || !this.running) return;
    const now = this.ctx.currentTime;
    const f = Math.min(1, Math.max(0, rpm / maxRpm));

    if (this.sampleSource) {
      this.sampleSource.playbackRate.setTargetAtTime(0.72 + f * 0.88, now, 0.08);
      this.sampleBus.gain.setTargetAtTime(0.34 + f * 0.42, now, 0.08);
      this.master.gain.setTargetAtTime(0.72, now, 0.08);
      return;
    }

    let baseHz = 36 + f * 185;
    if (this.profile === 'vtwin') {
      baseHz = 18 + f * 78;
      this.osc2.frequency.setTargetAtTime(baseHz * 1.49, now, 0.04);
      this.osc3.frequency.setTargetAtTime(baseHz * 0.5, now, 0.04);
      this.lfo.frequency.setTargetAtTime(8 + f * 28, now, 0.04);
      this.filter.frequency.setTargetAtTime(220 + f * 980, now, 0.04);
    } else if (this.profile === 'boxer' || this.profile === 'ptwin') {
      baseHz = 24 + f * 105;
      this.osc2.frequency.setTargetAtTime(baseHz * 2.0, now, 0.04);
      this.osc3.frequency.setTargetAtTime(baseHz * 0.75, now, 0.04);
      this.lfo.frequency.setTargetAtTime(12 + f * 35, now, 0.04);
      this.filter.frequency.setTargetAtTime(260 + f * 1200, now, 0.04);
    } else if (this.profile === 'electric') {
      baseHz = 140 + f * 1050;
      this.osc2.frequency.setTargetAtTime(baseHz * 1.5, now, 0.03);
      this.osc3.frequency.setTargetAtTime(baseHz * 2.0, now, 0.03);
      this.lfo.frequency.setTargetAtTime(4 + f * 12, now, 0.03);
      this.filter.frequency.setTargetAtTime(500 + f * 2600, now, 0.03);
    } else if (this.profile === 'supercharged') {
      baseHz = 38 + f * 210;
      this.osc2.frequency.setTargetAtTime(baseHz * 1.98, now, 0.03);
      // High-pitch supercharger whine!
      this.osc3.frequency.setTargetAtTime(420 + f * 2800, now, 0.03);
      this.lfo.frequency.setTargetAtTime(24 + f * 60, now, 0.03);
      this.filter.frequency.setTargetAtTime(380 + f * 2200, now, 0.03);
    } else {
      // V4 / CP4 / Hayabusa I4
      baseHz = (this.profile === 'v4' ? 42 : 38) + f * 230;
      this.osc2.frequency.setTargetAtTime(baseHz * (this.profile === 'cp4' ? 1.5 : 2.0), now, 0.03);
      this.osc3.frequency.setTargetAtTime(baseHz * 3.0, now, 0.03);
      this.lfo.frequency.setTargetAtTime(20 + f * 75, now, 0.03);
      this.filter.frequency.setTargetAtTime(340 + f * 2100, now, 0.03);
    }

    this.osc1.frequency.setTargetAtTime(baseHz, now, 0.03);
    const vol = this.profile === 'electric' ? 0.04 + f * 0.055 : 0.075 + f * 0.075;
    this.master.gain.setTargetAtTime(vol, now, 0.04);
  }
}
