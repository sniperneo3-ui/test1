export interface AudioPreferences {
  sfx: boolean;
  music: boolean;
  muteAll: boolean;
  haptics: boolean;
}

export type AudioChannel = 'sfx' | 'music';

export class AudioController {
  private preferences: AudioPreferences = { sfx: true, music: true, muteAll: false, haptics: true };
  private context?: AudioContext;
  private readonly active = new Map<OscillatorNode, AudioChannel>();

  setPreferences(preferences: AudioPreferences): void {
    this.preferences = { ...preferences };
    for (const [oscillator, channel] of this.active) {
      if (this.preferences.muteAll || !this.preferences[channel]) {
        oscillator.stop();
        this.active.delete(oscillator);
      }
    }
  }

  async playTone(channel: AudioChannel = 'sfx', frequency = 660, durationMs = 120): Promise<boolean> {
    if (this.preferences.muteAll || !this.preferences[channel]) return false;
    if (typeof window === 'undefined' || !window.AudioContext) return false;
    this.context ??= new window.AudioContext();
    await this.context.resume();
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(0.06, this.context.currentTime);
    oscillator.frequency.setValueAtTime(frequency, this.context.currentTime);
    oscillator.connect(gain);
    gain.connect(this.context.destination);
    this.active.set(oscillator, channel);
    oscillator.addEventListener('ended', () => this.active.delete(oscillator), { once: true });
    oscillator.start();
    oscillator.stop(this.context.currentTime + durationMs / 1000);
    return true;
  }
}

export class HapticsService {
  private enabled = true;

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  pulse(durationMs = 50): boolean {
    if (!this.enabled || typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return false;
    return navigator.vibrate(durationMs);
  }
}
