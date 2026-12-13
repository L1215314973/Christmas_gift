import { SoundscapeController } from '@/engine/core/soundscape';
import { musicFile } from './audioConfig';

const cues = {
  click: { notes: [523, 680], interval: 0.048, length: 0.12, wave: 'sine' },
  ornament: { notes: [784, 1047, 1319], interval: 0.065, length: 0.29, wave: 'sine' },
  shake: { notes: [182, 215, 177, 222], interval: 0.10, length: 0.085, wave: 'triangle' },
  open: { notes: [392, 523, 659, 784], interval: 0.060, length: 0.34, wave: 'triangle' },
  reveal: { notes: [523, 659, 784, 1047, 1319], interval: 0.10, length: 0.54, wave: 'sine' },
} satisfies Record<string, { notes: number[]; interval: number; length: number; wave: OscillatorType }>;

export class JourneyAudio {
  private music: SoundscapeController | HTMLAudioElement | null = null;
  private effects: AudioContext | null = null;
  private effectGain: GainNode | null = null;
  private musicVolume = 0.62;
  private effectVolume = 0.7;

  async setMusicPlaying(playing: boolean) {
    if (!this.music && playing) {
      if (musicFile) {
        const file = new Audio(`${import.meta.env.BASE_URL}${musicFile}`);
        file.loop = true;
        file.volume = this.musicVolume;
        this.music = file;
      } else {
        this.music = new SoundscapeController();
        this.music.setVolume(this.musicVolume);
      }
    }
    if (this.music instanceof SoundscapeController) await this.music.setMuted(!playing);
    else if (this.music) {
      if (playing) await this.music.play();
      else this.music.pause();
    }
  }

  setMusicVolume(volume: number) {
    this.musicVolume = volume;
    if (this.music instanceof SoundscapeController) this.music.setVolume(volume);
    else if (this.music) this.music.volume = volume;
  }

  setEffectVolume(volume: number) {
    this.effectVolume = volume;
    if (this.effects && this.effectGain) this.effectGain.gain.setTargetAtTime(volume * 0.53, this.effects.currentTime, 0.025);
  }

  async unlockEffects() {
    if (!this.effects) {
      const context = new AudioContext();
      const gain = context.createGain();
      gain.gain.value = this.effectVolume * 0.53;
      gain.connect(context.destination);
      this.effects = context;
      this.effectGain = gain;
    }
    if (this.effects.state !== 'running') await this.effects.resume();
  }

  play(cue: keyof typeof cues) {
    const context = this.effects;
    const destination = this.effectGain;
    if (!context || context.state !== 'running' || !destination || !this.effectVolume) return;
    const { notes, interval, length, wave } = cues[cue];
    notes.forEach((frequency, index) => {
      const at = context.currentTime + 0.004 + index * interval;
      const oscillator = context.createOscillator();
      const envelope = context.createGain();
      oscillator.type = wave;
      oscillator.frequency.value = frequency;
      envelope.gain.setValueAtTime(0.0001, at);
      envelope.gain.exponentialRampToValueAtTime(0.21, at + 0.009);
      envelope.gain.exponentialRampToValueAtTime(0.0001, at + length);
      oscillator.connect(envelope).connect(destination);
      oscillator.start(at);
      oscillator.stop(at + length + 0.01);
      oscillator.onended = () => { oscillator.disconnect(); envelope.disconnect(); };
    });
  }

  async dispose() {
    if (this.music instanceof SoundscapeController) await this.music.dispose();
    else if (this.music) this.music.pause();
    if (this.effects && this.effects.state !== 'closed') await this.effects.close();
  }
}
