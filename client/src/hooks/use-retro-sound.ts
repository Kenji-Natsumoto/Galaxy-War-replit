import { useCallback, useRef, useEffect } from 'react';

type SoundType = 'shoot' | 'enemy-shoot' | 'explosion' | 'start' | 'gameover' | 'dive';

export function useRetroSound() {
  const audioContextRef = useRef<AudioContext | null>(null);
  const masterGainRef = useRef<GainNode | null>(null);

  useEffect(() => {
    // Initialize AudioContext on first user interaction if possible, 
    // but React effects run after mount. We'll lazy init on first play if needed.
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (AudioContextClass) {
      audioContextRef.current = new AudioContextClass();
      masterGainRef.current = audioContextRef.current.createGain();
      masterGainRef.current.gain.value = 0.3; // Master volume
      masterGainRef.current.connect(audioContextRef.current.destination);
    }

    return () => {
      if (audioContextRef.current?.state !== 'closed') {
        audioContextRef.current?.close();
      }
    };
  }, []);

  const playSound = useCallback((type: SoundType) => {
    if (!audioContextRef.current || !masterGainRef.current) return;
    
    // Resume context if suspended (browser autoplay policy)
    if (audioContextRef.current.state === 'suspended') {
      audioContextRef.current.resume();
    }

    const ctx = audioContextRef.current;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.connect(gain);
    gain.connect(masterGainRef.current);

    const now = ctx.currentTime;

    switch (type) {
      case 'shoot':
        // High pitch sweep down
        osc.type = 'square';
        osc.frequency.setValueAtTime(880, now);
        osc.frequency.exponentialRampToValueAtTime(110, now + 0.1);
        gain.gain.setValueAtTime(0.5, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.1);
        osc.start(now);
        osc.stop(now + 0.1);
        break;

      case 'enemy-shoot':
        // Lower pitch noise-like
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(440, now);
        osc.frequency.linearRampToValueAtTime(100, now + 0.2);
        gain.gain.setValueAtTime(0.3, now);
        gain.gain.linearRampToValueAtTime(0.01, now + 0.2);
        osc.start(now);
        osc.stop(now + 0.2);
        break;

      case 'explosion':
        // White noise approximation using many oscillators or just a rough wave
        // Creating true white noise needs a buffer, let's use a rough sawtooth cluster for "crunch"
        const duration = 0.3;
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(100, now);
        osc.frequency.exponentialRampToValueAtTime(10, now + duration);
        
        // Add a second oscillator for dissonance
        const osc2 = ctx.createOscillator();
        osc2.type = 'square';
        osc2.frequency.setValueAtTime(150, now);
        osc2.frequency.exponentialRampToValueAtTime(20, now + duration);
        osc2.connect(gain);
        osc2.start(now);
        osc2.stop(now + duration);

        gain.gain.setValueAtTime(1, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + duration);
        osc.start(now);
        osc.stop(now + duration);
        break;

      case 'start':
        // Simple melody
        osc.type = 'square';
        gain.gain.value = 0.5;
        
        const notes = [440, 554, 659, 880]; // A4, C#5, E5, A5
        notes.forEach((freq, i) => {
            const noteOsc = ctx.createOscillator();
            const noteGain = ctx.createGain();
            noteOsc.type = 'square';
            noteOsc.frequency.value = freq;
            noteOsc.connect(noteGain);
            noteGain.connect(masterGainRef.current!);
            
            const time = now + i * 0.1;
            noteGain.gain.setValueAtTime(0.5, time);
            noteGain.gain.exponentialRampToValueAtTime(0.01, time + 0.1);
            
            noteOsc.start(time);
            noteOsc.stop(time + 0.1);
        });
        break;
        
      case 'gameover':
        // Sad slide down
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(300, now);
        osc.frequency.linearRampToValueAtTime(50, now + 1);
        gain.gain.setValueAtTime(0.5, now);
        gain.gain.linearRampToValueAtTime(0.01, now + 1);
        osc.start(now);
        osc.stop(now + 1);
        break;

      case 'dive':
        // Siren sound (warble)
        osc.type = 'sine';
        osc.frequency.setValueAtTime(600, now);
        osc.frequency.linearRampToValueAtTime(400, now + 0.3);
        gain.gain.setValueAtTime(0.2, now);
        gain.gain.linearRampToValueAtTime(0.01, now + 0.3);
        osc.start(now);
        osc.stop(now + 0.3);
        break;
    }
  }, []);

  return { playSound };
}
