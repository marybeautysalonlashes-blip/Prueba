// Chiptune Audio Synth for Dungeon Knight

class SoundSynth {
  private ctx: AudioContext | null = null;
  private isMuted: boolean = false;
  private musicIntervalId: any = null;
  private isMusicPlaying: boolean = false;

  constructor() {
    // Initialized lazily on first user interaction to bypass browser block
  }

  private initCtx() {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioContextClass) {
        this.ctx = new AudioContextClass();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  public setMute(mute: boolean) {
    this.isMuted = mute;
    if (mute) {
      this.stopMusic();
    } else {
      this.startMusic();
    }
  }

  public getMuted(): boolean {
    return this.isMuted;
  }

  public playSwing() {
    this.initCtx();
    if (this.isMuted || !this.ctx) return;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(440, this.ctx.currentTime);
    // rapid drop in frequency to simulate a swing
    osc.frequency.exponentialRampToValueAtTime(100, this.ctx.currentTime + 0.15);
    
    gain.gain.setValueAtTime(0.15, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.15);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start();
    osc.stop(this.ctx.currentTime + 0.16);
  }

  public playHitEnemy() {
    this.initCtx();
    if (this.isMuted || !this.ctx) return;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    
    osc.type = 'square';
    osc.frequency.setValueAtTime(220, this.ctx.currentTime);
    osc.frequency.setValueAtTime(500, this.ctx.currentTime + 0.05);
    osc.frequency.setValueAtTime(120, this.ctx.currentTime + 0.1);
    
    gain.gain.setValueAtTime(0.12, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.15);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start();
    osc.stop(this.ctx.currentTime + 0.16);
  }

  public playHitPlayer() {
    this.initCtx();
    if (this.isMuted || !this.ctx) return;

    // Deep low vibration
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(180, this.ctx.currentTime);
    osc.frequency.linearRampToValueAtTime(60, this.ctx.currentTime + 0.25);
    
    gain.gain.setValueAtTime(0.25, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.25);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start();
    osc.stop(this.ctx.currentTime + 0.26);
  }

  public playCoin() {
    this.initCtx();
    if (this.isMuted || !this.ctx) return;

    const time = this.ctx.currentTime;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.1, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.25);
    gain.connect(this.ctx.destination);

    // Arpeggio sound: first note
    const osc1 = this.ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(987.77, time); // B5
    osc1.connect(gain);
    osc1.start(time);
    osc1.stop(time + 0.08);

    // Second note
    const osc2 = this.ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(1318.51, time + 0.08); // E6
    osc2.connect(gain);
    osc2.start(time + 0.08);
    osc2.stop(time + 0.25);
  }

  public playChestOpen() {
    this.initCtx();
    if (this.isMuted || !this.ctx) return;

    const time = this.ctx.currentTime;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.15, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.4);
    gain.connect(this.ctx.destination);

    // Retro triple note arpeggio G4 -> B4 -> D5 -> G5
    const freqs = [392, 493.88, 587.33, 783.99];
    freqs.forEach((freq, idx) => {
      const osc = this.ctx!.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, time + idx * 0.08);
      osc.connect(gain);
      osc.start(time + idx * 0.08);
      osc.stop(time + (idx + 1) * 0.08 + 0.1);
    });
  }

  public playShoot() {
    this.initCtx();
    if (this.isMuted || !this.ctx) return;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    
    // Blast/pew sound
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(600, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(100, this.ctx.currentTime + 0.3);
    
    gain.gain.setValueAtTime(0.3, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.3);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(4000, this.ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(200, this.ctx.currentTime + 0.3);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start();
    osc.stop(this.ctx.currentTime + 0.3);
  }

  public playPowerUp() {
    this.initCtx();
    if (this.isMuted || !this.ctx) return;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(300, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1200, this.ctx.currentTime + 0.35);
    
    gain.gain.setValueAtTime(0.08, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.35);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start();
    osc.stop(this.ctx.currentTime + 0.36);
  }

  public playLevelUp() {
    this.initCtx();
    if (this.isMuted || !this.ctx) return;

    const time = this.ctx.currentTime;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.2, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.6);
    gain.connect(this.ctx.destination);

    // Dynamic triumphant major chord
    const scale = [261.63, 329.63, 392.00, 523.25, 659.25, 783.99]; // C4, E4, G4, C5, E5, G5
    scale.forEach((freq, idx) => {
      const osc = this.ctx!.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, time + idx * 0.08);
      osc.connect(gain);
      osc.start(time + idx * 0.08);
      osc.stop(time + 0.5 + idx * 0.03);
    });
  }

  public playGameOver() {
    this.initCtx();
    if (this.isMuted || !this.ctx) return;

    const time = this.ctx.currentTime;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.2, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.7);
    gain.connect(this.ctx.destination);

    // Sad downward sequence
    const notes = [311.13, 277.18, 246.94, 207.65, 164.81]; // Eb4 -> Db4 -> B3 -> Ab3 -> E3
    notes.forEach((freq, idx) => {
      const osc = this.ctx!.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, time + idx * 0.12);
      osc.connect(gain);
      osc.start(time + idx * 0.12);
      osc.stop(time + 0.5 + idx * 0.05);
    });
  }

  // Chiptune background music loop simulation
  public startMusic() {
    if (this.isMuted || this.isMusicPlaying) return;
    this.initCtx();
    if (!this.ctx) return;

    this.isMusicPlaying = true;
    let beatIdx = 0;

    // Simple bassline and melody chiptune logic loop in minor keys
    const melodyPattern = [
      196.00, 220.00, 233.08, 261.63, 293.66, 311.13, 349.23, 392.00,
      196.00, 220.00, 233.08, 261.63, 293.66, 311.13, 392.00, 311.13
    ]; // G minor sequence (G3 to G4)

    const bassPattern = [
      98.00, 98.00, 116.54, 116.54, 130.81, 130.81, 146.83, 146.83,
      98.00, 98.00, 116.54, 116.54, 130.81, 146.83, 98.00, 98.00
    ];

    this.musicIntervalId = setInterval(() => {
      if (this.isMuted || !this.ctx) return;
      
      const time = this.ctx.currentTime;
      
      // Bass line (triangle channel)
      const bassOsc = this.ctx.createOscillator();
      const bassGain = this.ctx.createGain();
      bassOsc.type = 'triangle';
      bassOsc.frequency.setValueAtTime(bassPattern[beatIdx % bassPattern.length], time);
      bassGain.gain.setValueAtTime(0.04, time);
      bassGain.gain.exponentialRampToValueAtTime(0.001, time + 0.24);
      bassOsc.connect(bassGain);
      bassGain.connect(this.ctx.destination);
      bassOsc.start(time);
      bassOsc.stop(time + 0.25);

      // Simple melodic pulse on strong beats
      if (beatIdx % 2 === 0) {
        const melOsc = this.ctx.createOscillator();
        const melGain = this.ctx.createGain();
        melOsc.type = 'sine';
        
        let melFreq = melodyPattern[(beatIdx / 2) % melodyPattern.length];
        
        // Add random variation sometimes
        if (Math.random() > 0.7) {
          melFreq *= 1.5; // harmony shift
        }

        melOsc.frequency.setValueAtTime(melFreq, time);
        melGain.gain.setValueAtTime(0.02, time);
        melGain.gain.exponentialRampToValueAtTime(0.001, time + 0.18);
        melOsc.connect(melGain);
        melGain.connect(this.ctx.destination);
        melOsc.start(time);
        melOsc.stop(time + 0.2);
      }

      beatIdx++;
    }, 280); // 107 BPM rhythmic ticking
  }

  public stopMusic() {
    this.isMusicPlaying = false;
    if (this.musicIntervalId) {
      clearInterval(this.musicIntervalId);
      this.musicIntervalId = null;
    }
  }
}

export const gameSound = new SoundSynth();
