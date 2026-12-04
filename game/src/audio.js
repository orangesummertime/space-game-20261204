// Every sound is synthesised with WebAudio: no audio files, nothing fetched. The
// context is created on the first user gesture (browsers refuse sound before one),
// so createSound() is safe to call at boot and start() is called on launch.

export function createSound() {
  let context = null;
  let master = null;
  let thrustGain = null;
  let thrustOsc = null;
  let padStarted = false;
  let muted = false;

  /** Build the context and the always-on nodes, once, on a gesture. */
  function ensure() {
    if (context !== null) return true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(context.destination);
      // The thrust hum: a low sawtooth through a low-pass, silent until thrusting.
      thrustOsc = context.createOscillator();
      thrustOsc.type = 'sawtooth';
      thrustOsc.frequency.value = 52;
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 320;
      thrustGain = context.createGain();
      thrustGain.gain.value = 0;
      thrustOsc.connect(filter);
      filter.connect(thrustGain);
      thrustGain.connect(master);
      thrustOsc.start();
      return true;
    } catch {
      context = null;
      return false;
    }
  }

  /** A short tone: frequency, seconds, shape, volume, and an optional slide to. */
  function tone(freq, seconds, type, volume, slideTo) {
    if (!ensure() || muted) return;
    const now = context.currentTime;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + seconds);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
    osc.connect(gain);
    gain.connect(master);
    osc.start(now);
    osc.stop(now + seconds + 0.02);
  }

  /** A burst of filtered noise: the collision thud and the scan's static kiss. */
  function noise(seconds, volume, filterFreq) {
    if (!ensure() || muted) return;
    const now = context.currentTime;
    const length = Math.max(1, Math.floor(context.sampleRate * seconds));
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = context.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(now);
  }

  /** The deep ambient pad under everything: two detuned sines, barely there. */
  function startPad() {
    if (!ensure() || padStarted || muted) return;
    padStarted = true;
    for (const freq of [55, 55.7, 110.3]) {
      const osc = context.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const gain = context.createGain();
      gain.gain.value = 0.035;
      osc.connect(gain);
      gain.connect(master);
      osc.start();
    }
  }

  return {
    /** Call on the first gesture; safe to call again. */
    start() {
      if (ensure()) {
        if (context.state === 'suspended') context.resume().catch(() => {});
        startPad();
      }
    },
    /** The thrust hum follows the throttle, 0 to 1. */
    setThrust(level) {
      if (!ensure()) return;
      thrustGain.gain.setTargetAtTime(muted ? 0 : level * 0.16, context.currentTime, 0.08);
      thrustOsc.frequency.setTargetAtTime(52 + level * 26, context.currentTime, 0.1);
    },
    /** The scan's answering ping, rising as the ring closes. */
    scanTick(progress) {
      tone(620 + progress * 420, 0.09, 'sine', 0.16);
    },
    /** A discovery lands: a small rising arpeggio. */
    discover() {
      tone(523.25, 0.16, 'triangle', 0.22);
      setTimeout(() => tone(659.25, 0.16, 'triangle', 0.22), 90);
      setTimeout(() => tone(783.99, 0.3, 'triangle', 0.24), 180);
      setTimeout(() => tone(1046.5, 0.42, 'sine', 0.18), 270);
    },
    /** A cache picked up: one bright blip. */
    pickup() {
      tone(880, 0.1, 'sine', 0.18, 1320);
    },
    /** A rock hit: a low thud and a falling tone. */
    hit() {
      noise(0.22, 0.5, 420);
      tone(140, 0.25, 'square', 0.2, 55);
    },
    /** Fuel running low: two warning beeps. */
    lowFuel() {
      tone(440, 0.12, 'square', 0.12);
      setTimeout(() => tone(440, 0.12, 'square', 0.12), 180);
    },
    /** Docked at the Gate: a soft two-note welcome. */
    dock() {
      tone(392, 0.18, 'sine', 0.16);
      setTimeout(() => tone(523.25, 0.26, 'sine', 0.16), 140);
    },
    /** The survey is complete: a short fanfare. */
    fanfare() {
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
        setTimeout(() => tone(freq, 0.4, 'triangle', 0.22), i * 130);
      });
    },
    /** Toggle mute; returns the new state. */
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    isMuted() {
      return muted;
    },
  };
}
