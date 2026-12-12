type Sound = 'choice' | 'interact' | 'fire' | 'ripples' | 'strike' | 'parry' | 'hit' | 'finish';

const notes: Record<Sound, [number, number, number]> = {
  choice: [263, 197, .18], interact: [392, 523, .23], fire: [86, 37, .65],
  ripples: [140, 650, .52], strike: [151, 64, .12], parry: [670, 410, .28],
  hit: [93, 41, .24], finish: [196, 392, .45],
};

export class GameAudio {
  private context?: AudioContext;
  private bed?: GainNode;
  private enabled = false;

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
        wind.connect(this.bed).connect(audio.destination);
        wind.start();
      }
      this.bed.gain.setTargetAtTime(.23, audio.currentTime, .2);
    } catch { /* The game still works without Web Audio. */ }
  }

  play(sound: Sound): void {
    const audio = this.context;
    if (!this.enabled || !audio || audio.state !== 'running') return;
    const now = audio.currentTime;
    const [from, to, duration] = notes[sound];
    const oscillator = audio.createOscillator();
    const volume = audio.createGain();
    oscillator.type = sound === 'hit' || sound === 'fire' ? 'triangle' : 'sine';
    oscillator.frequency.setValueAtTime(from, now);
    oscillator.frequency.exponentialRampToValueAtTime(to, now + duration);
    volume.gain.setValueAtTime(.0001, now);
    volume.gain.exponentialRampToValueAtTime(.11, now + .025);
    volume.gain.exponentialRampToValueAtTime(.0001, now + duration);
    oscillator.connect(volume).connect(audio.destination);
    oscillator.start();
    oscillator.stop(now + duration + .01);
  }
}
