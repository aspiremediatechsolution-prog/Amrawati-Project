/**
 * Synthesizes a warm, lush cinematic ambient soundtrack using Web Audio API
 * (no external audio files required, starts cleanly on user gesture).
 */
class CinematicDroneMusic {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private stepTimer: number | null = null;
  private activeNodes: AudioNode[] = [];
  private isPlaying = false;
  private stepIndex = 0;

  // Dreamy cinematic progression: Cmaj9 -> Am9 -> Fmaj9 -> G6
  private readonly chords: ReadonlyArray<ReadonlyArray<number>> = [
    [130.81, 196.0, 246.94, 293.66, 329.63], // Cmaj9
    [110.0, 164.81, 220.0, 246.94, 261.63], // Am9
    [87.31, 130.81, 174.61, 220.0, 261.63], // Fmaj7
    [98.0, 146.83, 196.0, 246.94, 329.63], // G6
  ];

  // Gentle pentatonic bell/harp melody frequencies
  private readonly melodyNotes: ReadonlyArray<number> = [
    523.25, 659.25, 587.33, 493.88, 659.25, 783.99, 659.25, 587.33,
    440.0, 523.25, 587.33, 659.25, 523.25, 493.88, 392.0, 440.0,
  ];

  public start(): void {
    if (this.isPlaying) return;
    if (typeof window === 'undefined') return;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    const ctx = this.ctx;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    this.isPlaying = true;
    this.stepIndex = 0;

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, ctx.currentTime);
    master.gain.exponentialRampToValueAtTime(0.2, ctx.currentTime + 1.4);
    master.connect(ctx.destination);
    this.masterGain = master;

    // Warm stereo echo bus for harp/bell notes
    const delayL = ctx.createDelay(1.0);
    delayL.delayTime.value = 0.42;
    const delayR = ctx.createDelay(1.0);
    delayR.delayTime.value = 0.63;
    const fbFilter = ctx.createBiquadFilter();
    fbFilter.type = 'lowpass';
    fbFilter.frequency.value = 1800;
    const fbGain = ctx.createGain();
    fbGain.gain.value = 0.36;

    const merger = ctx.createChannelMerger(2);
    delayL.connect(merger, 0, 0);
    delayR.connect(merger, 0, 1);
    delayL.connect(fbFilter);
    delayR.connect(fbFilter);
    fbFilter.connect(fbGain);
    fbGain.connect(delayL);
    fbGain.connect(delayR);
    merger.connect(master);

    this.activeNodes.push(master, delayL, delayR, fbFilter, fbGain, merger);

    const scheduleStep = () => {
      if (!this.isPlaying || !this.ctx || !this.masterGain) return;
      const now = this.ctx.currentTime;
      const chordIdx = Math.floor(this.stepIndex / 4) % this.chords.length;

      // Play lush pad chord every 4 steps (every ~4.8 seconds)
      if (this.stepIndex % 4 === 0) {
        this.playPadChord(this.ctx, master, this.chords[chordIdx], now, 5.2);
      }

      // Play delicate cinematic chime note every step (~1.2 seconds)
      const noteFreq = this.melodyNotes[this.stepIndex % this.melodyNotes.length];
      this.playPluckNote(this.ctx, master, delayL, delayR, noteFreq, now);

      this.stepIndex++;
    };

    scheduleStep();
    this.stepTimer = window.setInterval(scheduleStep, 1200);
  }

  private playPadChord(
    ctx: AudioContext,
    dest: AudioNode,
    freqs: ReadonlyArray<number>,
    startTime: number,
    duration: number,
  ): void {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(520, startTime);
    filter.frequency.linearRampToValueAtTime(1150, startTime + duration * 0.45);
    filter.frequency.linearRampToValueAtTime(480, startTime + duration);

    const chordGain = ctx.createGain();
    chordGain.gain.setValueAtTime(0.0001, startTime);
    chordGain.gain.linearRampToValueAtTime(0.16 / freqs.length, startTime + 1.1);
    chordGain.gain.linearRampToValueAtTime(0.0001, startTime + duration);

    filter.connect(chordGain);
    chordGain.connect(dest);

    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, startTime);
      osc.detune.setValueAtTime((idx % 2 === 0 ? 1 : -1) * 5, startTime);
      osc.connect(filter);
      osc.start(startTime);
      osc.stop(startTime + duration + 0.05);
    });
  }

  private playPluckNote(
    ctx: AudioContext,
    dryDest: AudioNode,
    delayL: AudioNode,
    delayR: AudioNode,
    freq: number,
    startTime: number,
  ): void {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, startTime);

    const harmonic = ctx.createOscillator();
    harmonic.type = 'triangle';
    harmonic.frequency.setValueAtTime(freq * 2, startTime);

    const harmGain = ctx.createGain();
    harmGain.gain.value = 0.08;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(0.09, startTime + 0.04);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + 2.2);

    osc.connect(env);
    harmonic.connect(harmGain);
    harmGain.connect(env);

    env.connect(dryDest);
    env.connect(delayL);
    env.connect(delayR);

    osc.start(startTime);
    harmonic.start(startTime);
    osc.stop(startTime + 2.25);
    harmonic.stop(startTime + 2.25);
  }

  public stop(): void {
    if (!this.isPlaying) return;
    this.isPlaying = false;

    if (this.stepTimer !== null) {
      window.clearInterval(this.stepTimer);
      this.stepTimer = null;
    }

    const ctx = this.ctx;
    const master = this.masterGain;
    const nodes = this.activeNodes;
    this.masterGain = null;
    this.activeNodes = [];

    if (ctx && master) {
      const now = ctx.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), now);
      master.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
      window.setTimeout(() => {
        nodes.forEach((n) => {
          try {
            n.disconnect();
          } catch {
            // ignore already disconnected nodes
          }
        });
      }, 500);
    }
  }

  public dispose(): void {
    this.stop();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}

export const droneMusic = new CinematicDroneMusic();
