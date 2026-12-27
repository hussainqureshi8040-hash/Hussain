/**
 * Procedural Web Audio synthesizer for Vice Horizon.
 * Engine RPM roar, nitro whoosh, tire screech, impact thud,
 * police siren, pickup chime, and optional Vice synthwave groove.
 */
export class GameAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;

  private sirenOsc: OscillatorNode | null = null;
  private sirenGain: GainNode | null = null;

  private screechSource: AudioBufferSourceNode | null = null;
  private screechFilter: BiquadFilterNode | null = null;
  private screechGain: GainNode | null = null;

  private musicTimer: number | null = null;
  private musicStep = 0;

  public muted = false;
  public radioOn = true;
  public trackIndex = 0;
  private unlocked = false;

  public unlock(): void {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.42;
      this.masterGain.connect(this.ctx.destination);

      // Engine twin-oscillator synth
      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 340;
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;

      this.engineOsc1 = this.ctx.createOscillator();
      this.engineOsc1.type = 'sawtooth';
      this.engineOsc1.frequency.value = 55;

      this.engineOsc2 = this.ctx.createOscillator();
      this.engineOsc2.type = 'triangle';
      this.engineOsc2.frequency.value = 110;

      this.engineOsc1.connect(this.engineFilter);
      this.engineOsc2.connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.masterGain);
      this.engineOsc1.start();
      this.engineOsc2.start();

      // Siren
      this.sirenOsc = this.ctx.createOscillator();
      this.sirenOsc.type = 'triangle';
      this.sirenOsc.frequency.value = 660;
      this.sirenGain = this.ctx.createGain();
      this.sirenGain.gain.value = 0;
      const sirenFilter = this.ctx.createBiquadFilter();
      sirenFilter.type = 'bandpass';
      sirenFilter.frequency.value = 880;
      sirenFilter.Q.value = 2.0;
      this.sirenOsc.connect(sirenFilter);
      sirenFilter.connect(this.sirenGain);
      this.sirenGain.connect(this.masterGain);
      this.sirenOsc.start();

      // Tire screech noise loop
      const bufSize = this.ctx.sampleRate * 2;
      const noiseBuf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.screechSource = this.ctx.createBufferSource();
      this.screechSource.buffer = noiseBuf;
      this.screechSource.loop = true;
      this.screechFilter = this.ctx.createBiquadFilter();
      this.screechFilter.type = 'bandpass';
      this.screechFilter.frequency.value = 1650;
      this.screechFilter.Q.value = 6;
      this.screechGain = this.ctx.createGain();
      this.screechGain.gain.value = 0;
      this.screechSource.connect(this.screechFilter);
      this.screechFilter.connect(this.screechGain);
      this.screechGain.connect(this.masterGain);
      this.screechSource.start();

      this.unlocked = true;
      this.startRadioLoop();
    } catch {
      // Audio unavailable
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.42, this.ctx.currentTime, 0.04);
    }
  }

  public toggleRadio(): boolean {
    this.radioOn = !this.radioOn;
    return this.radioOn;
  }

  public cycleTrack(): number {
    this.trackIndex = (this.trackIndex + 1) % 3;
    this.radioOn = true;
    return this.trackIndex;
  }

  public update(params: {
    active: boolean;
    inVehicle: boolean;
    speedRatio: number; // 0..1.2
    throttle: boolean;
    drifting: boolean;
    nitro: boolean;
    sirenIntensity: number; // 0..1
    elapsed: number;
  }): void {
    if (!this.ctx || !this.unlocked || !this.engineGain || !this.engineOsc1 || !this.engineOsc2 || !this.engineFilter) return;
    const now = this.ctx.currentTime;

    if (!params.active || !params.inVehicle) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.12);
    } else {
      const s = Math.max(0, Math.min(1.25, params.speedRatio));
      // Fake gear sawtooth RPM modulation
      const gearRatio = (s * 4.2) % 1;
      const baseHz = 48 + s * 68 + gearRatio * 48 + (params.nitro ? 28 : 0);
      this.engineOsc1.frequency.setTargetAtTime(baseHz, now, 0.05);
      this.engineOsc2.frequency.setTargetAtTime(baseHz * 2.01, now, 0.05);
      this.engineFilter.frequency.setTargetAtTime(
        220 + (params.throttle ? 420 : 120) + s * 560 + (params.nitro ? 450 : 0),
        now,
        0.06,
      );
      this.engineGain.gain.setTargetAtTime(
        params.throttle ? 0.14 + s * 0.08 : 0.06 + s * 0.04,
        now,
        0.08,
      );
    }

    // Tire screech
    if (this.screechGain && this.screechFilter) {
      const targetScreech = params.active && params.inVehicle && params.drifting ? 0.085 : 0;
      this.screechGain.gain.setTargetAtTime(targetScreech, now, 0.05);
      this.screechFilter.frequency.setTargetAtTime(1400 + Math.sin(params.elapsed * 22) * 140, now, 0.05);
    }

    // Police siren
    if (this.sirenGain && this.sirenOsc) {
      const si = params.active ? params.sirenIntensity : 0;
      this.sirenGain.gain.setTargetAtTime(si * 0.09, now, 0.1);
      const wail = Math.sin(params.elapsed * 4.8) * 0.5 + 0.5;
      this.sirenOsc.frequency.setTargetAtTime(580 + wail * 390, now, 0.04);
    }
  }

  public playImpact(strength = 0.7): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(120 + strength * 40, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.18);
    g.gain.setValueAtTime(Math.min(0.45, 0.16 + strength * 0.25), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  public playChime(kind: 'cash' | 'stunt' | 'repair' | 'door' = 'cash'): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes =
      kind === 'stunt'
        ? [523.25, 659.25, 783.99, 1046.5]
        : kind === 'repair'
          ? [392, 493.88, 587.33, 783.99]
          : kind === 'door'
            ? [180, 120]
            : [587.33, 880];

    notes.forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = kind === 'door' ? 'square' : 'sine';
      const t = now + i * (kind === 'door' ? 0.04 : 0.065);
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(kind === 'door' ? 0.08 : 0.16, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + (kind === 'door' ? 0.08 : 0.28));
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.32);
    });
  }

  private startRadioLoop(): void {
    if (this.musicTimer !== null) return;
    const progressions = [
      // Track 0: Sunset Boulevard (warm synthwave minor)
      [110, 110, 146.83, 146.83, 130.81, 130.81, 98, 98],
      // Track 1: Ocean Drive Pulse
      [123.47, 123.47, 164.81, 164.81, 146.83, 146.83, 110, 110],
      // Track 2: Neon Palms 1986
      [98, 98, 130.81, 130.81, 116.54, 116.54, 87.31, 87.31],
    ];

    this.musicTimer = window.setInterval(() => {
      if (!this.ctx || !this.masterGain || this.muted || !this.radioOn || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const prog = progressions[this.trackIndex % progressions.length];
      const step = this.musicStep % 16;
      this.musicStep++;

      // Warm rolling bass eighth-note
      const root = prog[Math.floor(step / 2) % prog.length];
      const bass = this.ctx.createOscillator();
      const bf = this.ctx.createBiquadFilter();
      const bg = this.ctx.createGain();
      bass.type = 'sawtooth';
      bass.frequency.setValueAtTime(step % 2 === 0 ? root : root * 1.005, now);
      bf.type = 'lowpass';
      bf.frequency.setValueAtTime(step % 2 === 0 ? 480 : 320, now);
      bg.gain.setValueAtTime(0.052, now);
      bg.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
      bass.connect(bf);
      bf.connect(bg);
      bg.connect(this.masterGain);
      bass.start(now);
      bass.stop(now + 0.21);

      // Soft analog chord pad on beat 0 & 8
      if (step === 0 || step === 8) {
        const chordMult = [1, 1.189, 1.498];
        chordMult.forEach((m) => {
          if (!this.ctx || !this.masterGain) return;
          const pad = this.ctx.createOscillator();
          const pg = this.ctx.createGain();
          const pf = this.ctx.createBiquadFilter();
          pad.type = 'triangle';
          pad.frequency.setValueAtTime(root * 2 * m, now);
          pf.type = 'lowpass';
          pf.frequency.value = 1100;
          pg.gain.setValueAtTime(0.001, now);
          pg.gain.linearRampToValueAtTime(0.022, now + 0.22);
          pg.gain.exponentialRampToValueAtTime(0.001, now + 1.55);
          pad.connect(pf);
          pf.connect(pg);
          pg.connect(this.masterGain);
          pad.start(now);
          pad.stop(now + 1.6);
        });
      }

      // Soft kick on quarters
      if (step % 4 === 0) {
        const kick = this.ctx.createOscillator();
        const kg = this.ctx.createGain();
        kick.type = 'sine';
        kick.frequency.setValueAtTime(125, now);
        kick.frequency.exponentialRampToValueAtTime(42, now + 0.11);
        kg.gain.setValueAtTime(0.11, now);
        kg.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        kick.connect(kg);
        kg.connect(this.masterGain);
        kick.start(now);
        kick.stop(now + 0.17);
      }
    }, 220);
  }

  public dispose(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    try {
      this.engineOsc1?.stop();
      this.engineOsc2?.stop();
      this.sirenOsc?.stop();
      this.screechSource?.stop();
      void this.ctx?.close();
    } catch {
      // ignore
    }
  }
}
