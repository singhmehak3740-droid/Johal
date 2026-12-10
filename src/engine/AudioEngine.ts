import { WeatherPreset } from '../types/simulator';

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineGain: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private whineOsc: OscillatorNode | null = null;
  private whineGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private masterVolume = 0.65;
  private muted = false;
  private initialized = false;
  private lastStallBeep = 0;

  public unlock(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : this.masterVolume;
    this.masterGain.connect(this.ctx.destination);

    // Jet engine low-frequency rumble
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 52;

    const engineFilter = this.ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 180;

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0.0;

    this.engineOsc.connect(engineFilter);
    engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.masterGain);
    this.engineOsc.start();

    // High-bypass turbine fan whine
    this.whineOsc = this.ctx.createOscillator();
    this.whineOsc.type = 'sine';
    this.whineOsc.frequency.value = 260;

    this.whineGain = this.ctx.createGain();
    this.whineGain.gain.value = 0.0;

    this.whineOsc.connect(this.whineGain);
    this.whineGain.connect(this.masterGain);
    this.whineOsc.start();

    // Filtered noise for airflow & cabin wind rush
    const bufferSize = this.ctx.sampleRate * 2;
    this.noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.03 * white) / 1.03;
      lastOut = data[i];
    }

    const noiseSource = this.ctx.createBufferSource();
    noiseSource.buffer = this.noiseBuffer;
    noiseSource.loop = true;

    const windFilter = this.ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 480;
    windFilter.Q.value = 0.7;

    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0.0;

    noiseSource.connect(windFilter);
    windFilter.connect(this.windGain);
    this.windGain.connect(this.masterGain);
    noiseSource.start();

    // Dedicated High-Frequency Rain / Storm Hiss Loop
    const rainSource = this.ctx.createBufferSource();
    rainSource.buffer = this.noiseBuffer;
    rainSource.loop = true;

    const rainFilter = this.ctx.createBiquadFilter();
    rainFilter.type = 'highpass';
    rainFilter.frequency.value = 1450;

    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0.0;

    rainSource.connect(rainFilter);
    rainFilter.connect(this.rainGain);
    this.rainGain.connect(this.masterGain);
    rainSource.start();

    this.initialized = true;
  }

  public setVolume(volume: number, muted: boolean): void {
    this.masterVolume = volume;
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        muted ? 0 : volume,
        this.ctx.currentTime,
        0.05
      );
    }
  }

  public updateFlightAudio(
    thrustRatio: number,
    airspeedKts: number,
    activeFlight: boolean,
    stallWarning: boolean,
    enginesRunning = true,
    weather: WeatherPreset = 'cloudy',
    interiorCamera = false
  ): void {
    if (!this.initialized || !this.ctx || !this.engineGain || !this.engineOsc || !this.whineGain || !this.whineOsc || !this.windGain) {
      return;
    }

    const now = this.ctx.currentTime;
    const baseLevel = activeFlight ? 1 : 0.25;
    const engineActive = enginesRunning || thrustRatio > 0.02;

    const targetRumbleFreq = 46 + thrustRatio * 68;
    const targetRumbleGain = engineActive
      ? (0.04 + thrustRatio * 0.14) * baseLevel * (enginesRunning ? 1 : thrustRatio * 3)
      : 0;
    this.engineOsc.frequency.setTargetAtTime(targetRumbleFreq, now, 0.08);
    this.engineGain.gain.setTargetAtTime(targetRumbleGain, now, 0.1);

    const targetWhineFreq = 220 + thrustRatio * 420;
    const targetWhineGain = engineActive
      ? (0.006 + thrustRatio * 0.025) * baseLevel * (enginesRunning ? 1 : thrustRatio * 3)
      : 0;
    this.whineOsc.frequency.setTargetAtTime(targetWhineFreq, now, 0.08);
    this.whineGain.gain.setTargetAtTime(targetWhineGain, now, 0.1);

    const weatherWindBoost =
      weather === 'strong-winds' || weather === 'thunderstorm'
        ? 0.16
        : weather === 'lightning' || weather === 'heavy-rain'
          ? 0.11
          : weather === 'rain' || weather === 'snow'
            ? 0.05
            : 0;
    const camScale = interiorCamera ? 0.65 : 1.0;
    const windFactor = activeFlight ? Math.min(1, airspeedKts / 320) : 0.04;
    this.windGain.gain.setTargetAtTime((windFactor * 0.18 + weatherWindBoost) * camScale, now, 0.12);

    if (this.rainGain) {
      const targetRainGain =
        weather === 'heavy-rain' || weather === 'thunderstorm'
          ? 0.22
          : weather === 'rain' || weather === 'lightning'
            ? 0.11
            : 0;
      this.rainGain.gain.setTargetAtTime(targetRainGain * camScale, now, 0.2);
    }

    if (activeFlight && stallWarning && performance.now() - this.lastStallBeep > 650) {
      this.lastStallBeep = performance.now();
      this.playTone(740, 0.11, 0.09, 'square');
    }
  }

  public playThunder(): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    // Deep sub-bass thunder clap + filtered rolling rumble
    const boomOsc = this.ctx.createOscillator();
    const boomGain = this.ctx.createGain();
    boomOsc.type = 'triangle';
    boomOsc.frequency.setValueAtTime(72, now);
    boomOsc.frequency.exponentialRampToValueAtTime(28, now + 1.4);
    boomGain.gain.setValueAtTime(0.01, now);
    boomGain.gain.linearRampToValueAtTime(0.28, now + 0.06);
    boomGain.gain.exponentialRampToValueAtTime(0.001, now + 1.55);
    boomOsc.connect(boomGain);
    boomGain.connect(this.masterGain);
    boomOsc.start(now);
    boomOsc.stop(now + 1.6);

    if (this.noiseBuffer) {
      const rumbleSrc = this.ctx.createBufferSource();
      rumbleSrc.buffer = this.noiseBuffer;
      const rumbleFilter = this.ctx.createBiquadFilter();
      rumbleFilter.type = 'lowpass';
      rumbleFilter.frequency.setValueAtTime(340, now);
      rumbleFilter.frequency.exponentialRampToValueAtTime(95, now + 1.9);
      const rumbleGain = this.ctx.createGain();
      rumbleGain.gain.setValueAtTime(0.32, now);
      rumbleGain.gain.exponentialRampToValueAtTime(0.001, now + 2.0);
      rumbleSrc.connect(rumbleFilter);
      rumbleFilter.connect(rumbleGain);
      rumbleGain.connect(this.masterGain);
      rumbleSrc.start(now);
      rumbleSrc.stop(now + 2.05);
    }
  }

  public playClick(): void {
    if (!this.initialized) this.unlock();
    this.playTone(620, 0.045, 0.06, 'triangle');
  }

  public playGearSound(): void {
    if (!this.initialized) this.unlock();
    this.playTone(150, 0.24, 0.1, 'sawtooth');
  }

  public playEngineIgnition(starting: boolean): void {
    if (!this.initialized) this.unlock();
    this.playTone(starting ? 340 : 115, 0.34, 0.12, 'triangle');
  }

  public playTouchdown(): void {
    if (!this.initialized) this.unlock();
    this.playTone(78, 0.28, 0.22, 'sine');
  }

  public playAtcChirp(): void {
    if (!this.initialized) this.unlock();
    this.playTone(1040, 0.06, 0.06, 'sine');
    window.setTimeout(() => this.playTone(1320, 0.08, 0.06, 'sine'), 70);
  }

  public playStepComplete(): void {
    if (!this.initialized) this.unlock();
    this.playTone(880, 0.09, 0.05, 'triangle');
  }

  private playTone(
    freq: number,
    durationSec: number,
    gainLevel: number,
    type: OscillatorType
  ): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(gainLevel, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + durationSec);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start();
    osc.stop(this.ctx.currentTime + durationSec + 0.02);
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.initialized = false;
    }
  }
}
