export type Sound =
  | 'choice' | 'interact' | 'keys' | 'door' | 'lever' | 'paper' | 'cookie-tap'
  | 'fire' | 'ripples' | 'spell-release' | 'school-alarm' | 'guild-echo' | 'rubble'
  | 'strike' | 'parry' | 'hit' | 'finish' | 'dodge' | 'windup' | 'cleave' | 'ward' | 'arena-bell'
  | 'stone-step' | 'earth-step' | 'armor-step';
type Sweep = [from: number, to: number, volume: number, waveform: OscillatorType];
type Noise = [frequency: number, volume: number, bandwidth?: number];
interface Effect { duration: number; sweep?: Sweep; noise?: Noise }

const effects: Record<Sound, Effect> = {
  choice: { duration: .11, sweep: [253, 166, .049, 'sine'], noise: [492, .036] },
  interact: { duration: .15, sweep: [352, 493, .049, 'sine'] },
  keys: { duration: .25, sweep: [1340, 980, .056, 'triangle'], noise: [1810, .071, 1.7] },
  door: { duration: .33, sweep: [88, 52, .048, 'triangle'], noise: [335, .13, 2.4] },
  lever: { duration: .48, sweep: [168, 83, .071, 'triangle'], noise: [684, .16, 1.8] },
  paper: { duration: .20, noise: [1120, .093, 1.2] },
  'cookie-tap': { duration: .14, sweep: [160, 57, .041, 'triangle'], noise: [787, .055, 1.1] },
  fire: { duration: .58, sweep: [98, 35, .082, 'triangle'], noise: [523, .21, .56] },
  ripples: { duration: .48, sweep: [139, 594, .080, 'sine'], noise: [330, .14, 1.7] },
  'spell-release': { duration: .22, sweep: [490, 208, .056, 'sine'], noise: [780, .069, 1.15] },
  'school-alarm': { duration: .78, sweep: [508, 475, .065, 'triangle'], noise: [1760, .052, .8] },
  'guild-echo': { duration: .88, sweep: [318, 165, .071, 'sine'], noise: [1120, .082, .65] },
  'arena-bell': { duration: .91, sweep: [438, 421, .102, 'triangle'], noise: [1480, .065, 1.4] },
  rubble: { duration: 1.05, sweep: [93, 28, .07, 'triangle'], noise: [245, .21, .64] },
  strike: { duration: .15, sweep: [156, 69, .055, 'triangle'], noise: [1530, .13, .8] },
  parry: { duration: .23, sweep: [840, 650, .10, 'triangle'], noise: [2130, .16, 2.4] },
  hit: { duration: .23, sweep: [85, 38, .097, 'sine'], noise: [317, .21, .88] },
  finish: { duration: .27, sweep: [105, 43, .077, 'triangle'], noise: [561, .12, 1.2] },
  dodge: { duration: .23, noise: [598, .15, .71] },
  windup: { duration: .15, sweep: [95, 156, .064, 'triangle'] },
  cleave: { duration: .34, sweep: [67, 148, .082, 'triangle'], noise: [557, .11, .95] },
  ward: { duration: .26, sweep: [612, 242, .070, 'sine'], noise: [1093, .13, 1.25] },
  'stone-step': { duration: .078, sweep: [106, 58, .028, 'sine'], noise: [389, .11, 1.6] },
  'earth-step': { duration: .10, sweep: [85, 49, .024, 'sine'], noise: [195, .12, .9] },
  'armor-step': { duration: .13, sweep: [113, 49, .034, 'triangle'], noise: [962, .105, 2.2] },
};

export class GameAudio {
  private context?: AudioContext;
  private bed?: GainNode;
  private bedFilter?: BiquadFilterNode;
  private noiseBuffer?: AudioBuffer;
  private enabled = false;
  private ambienceActive = false;
  private air = { open: false, fire: 0 };

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) { this.bed?.gain.setTargetAtTime(0, this.context!.currentTime, .15); return; }
    try {
      const audio = this.context ??= new AudioContext();
      void audio.resume().catch(() => {});
      if (!this.bed) {
        const frames = audio.sampleRate * 3;
        const buffer = audio.createBuffer(1, frames, audio.sampleRate);
        const samples = buffer.getChannelData(0);
        for (let i = 1; i < frames; i++) samples[i] = (samples[i - 1] + .025 * (Math.random() * 2 - 1)) / 1.025;
        const wind = audio.createBufferSource();
        wind.buffer = buffer;
        wind.loop = true;
        this.bed = audio.createGain();
        this.bed.gain.value = 0;
        this.bedFilter = audio.createBiquadFilter();
        this.bedFilter.type = 'lowpass';
        wind.connect(this.bedFilter).connect(this.bed).connect(audio.destination);
        wind.start();
      }
      this.updateAir();
    } catch { /* The game still works without Web Audio. */ }
  }

  ambience(open: boolean, fire: number): void {
    if (open === this.air.open && Math.abs(fire - this.air.fire) < .06) return;
    this.air = { open, fire };
    this.updateAir();
  }

  setAmbienceActive(active: boolean): void {
    if (active === this.ambienceActive) return;
    this.ambienceActive = active;
    this.updateAir();
  }

  private updateAir(): void {
    if (!this.enabled || !this.context || !this.bed || !this.bedFilter) return;
    const { open, fire } = this.air;
    const time = this.context.currentTime;
    const volume = open ? .29 : .15 + fire * .12;
    this.bed.gain.setTargetAtTime(this.ambienceActive ? volume : 0, time, .19);
    this.bedFilter.frequency.setTargetAtTime(open ? 350 : 160 + fire * 590, time, .19);
  }

  play(sound: Sound): void {
    const audio = this.context;
    if (!this.enabled || !audio || audio.state !== 'running') return;
    const effect = effects[sound];
    const now = audio.currentTime;
    const { duration, sweep, noise } = effect;
    if (sweep) {
      const [from, to, level, waveform] = sweep;
      const oscillator = audio.createOscillator();
      oscillator.type = waveform;
      oscillator.frequency.setValueAtTime(from, now);
      oscillator.frequency.exponentialRampToValueAtTime(to, now + duration);
      oscillator.connect(this.envelope(audio, level, duration));
      oscillator.start(now);
      oscillator.stop(now + duration + .01);
    }
    if (noise) {
      if (!this.noiseBuffer || this.noiseBuffer.duration < duration) {
        const frames = Math.ceil(audio.sampleRate * Math.max(1, duration));
        this.noiseBuffer = audio.createBuffer(1, frames, audio.sampleRate);
        const values = this.noiseBuffer.getChannelData(0);
        for (let i = 0; i < values.length; i++) values[i] = Math.random() * 2 - 1;
      }
      const [frequency, level, bandwidth = 1] = noise;
      const source = audio.createBufferSource();
      const filter = audio.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = frequency * (.92 + Math.random() * .16);
      filter.Q.value = bandwidth;
      source.buffer = this.noiseBuffer;
      source.connect(filter).connect(this.envelope(audio, level, duration));
      const offset = Math.random() * Math.max(0, this.noiseBuffer.duration - duration);
      source.start(now, offset, duration);
    }
  }

  private envelope(audio: AudioContext, level: number, duration: number): GainNode {
    const now = audio.currentTime;
    const volume = audio.createGain();
    volume.gain.setValueAtTime(.0001, now);
    volume.gain.exponentialRampToValueAtTime(level, now + Math.min(.024, duration * .28));
    volume.gain.exponentialRampToValueAtTime(.0001, now + duration);
    volume.connect(audio.destination);
    return volume;
  }
}
