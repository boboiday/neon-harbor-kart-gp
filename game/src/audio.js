// All sound is synthesised live: engine hum that tracks speed, a breezy
// harbor music loop, and one-shot effects for race events. No assets.

export function createAudio() {
  let ctx = null;
  let master = null;
  let engineOsc = null;
  let engineGain = null;
  let engineFilter = null;
  let muted = false;
  let nextNoteAt = 0;
  let noteStep = 0;

  // Sunny pentatonic loop, bass and lead interleaved by step parity.
  const LEAD = [523, 0, 659, 784, 0, 659, 587, 0, 523, 0, 587, 659, 784, 0, 880, 784];
  const BASS = [131, 0, 0, 196, 0, 0, 165, 0, 147, 0, 0, 196, 220, 0, 196, 0];

  function unlock() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    ctx = new AudioCtor();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 70;
    const sub = ctx.createOscillator();
    sub.type = 'square';
    sub.frequency.value = 35;
    engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 620;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(engineFilter);
    sub.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(master);
    engineOsc.start();
    sub.start();
    engineOsc._sub = sub;
    nextNoteAt = ctx.currentTime + 0.1;
  }

  function tone(freq, seconds, type, volume, slideTo) {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const now = ctx.currentTime;
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + seconds);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
    osc.connect(gain);
    gain.connect(master);
    osc.start(now);
    osc.stop(now + seconds + 0.02);
  }

  function noiseBurst(seconds, volume, filterFreq) {
    if (!ctx || muted) return;
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    const gain = ctx.createGain();
    gain.gain.value = volume;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start();
  }

  function sfx(name) {
    if (!ctx) return;
    if (name === 'pickup') {
      tone(784, 0.12, 'triangle', 0.22);
      setTimeout(() => tone(1175, 0.16, 'triangle', 0.22), 70);
    } else if (name === 'boost') {
      noiseBurst(0.5, 0.3, 1400);
      tone(320, 0.45, 'sawtooth', 0.07, 880);
    } else if (name === 'hit') {
      tone(150, 0.3, 'sine', 0.4, 55);
      noiseBurst(0.22, 0.25, 500);
    } else if (name === 'shield') {
      tone(520, 0.35, 'sine', 0.18, 980);
    } else if (name === 'rocket') {
      noiseBurst(0.4, 0.22, 2200);
      tone(900, 0.35, 'square', 0.05, 1500);
    } else if (name === 'beep') {
      tone(440, 0.18, 'square', 0.16);
    } else if (name === 'go') {
      tone(880, 0.5, 'square', 0.2);
    } else if (name === 'lap') {
      tone(659, 0.14, 'triangle', 0.2);
      setTimeout(() => tone(988, 0.2, 'triangle', 0.2), 90);
    } else if (name === 'finish') {
      [523, 659, 784, 1047].forEach((freq, i) => {
        setTimeout(() => tone(freq, 0.34, 'triangle', 0.24), i * 130);
      });
    } else if (name === 'bump') {
      tone(110, 0.14, 'sine', 0.25, 70);
    }
  }

  function update(speedRatio, racing, musicOn) {
    if (!ctx) return;
    const now = ctx.currentTime;
    const targetGain = racing && !muted ? 0.045 + speedRatio * 0.05 : 0;
    engineGain.gain.setTargetAtTime(targetGain, now, 0.08);
    const pitch = 62 + speedRatio * 165;
    engineOsc.frequency.setTargetAtTime(pitch, now, 0.06);
    engineOsc._sub.frequency.setTargetAtTime(pitch / 2, now, 0.06);
    engineFilter.frequency.setTargetAtTime(520 + speedRatio * 1500, now, 0.1);
    if (!musicOn || muted) {
      nextNoteAt = Math.max(nextNoteAt, now + 0.05);
      return;
    }
    while (nextNoteAt < now + 0.18) {
      const step = noteStep % 16;
      const delay = Math.max(0, (nextNoteAt - now) * 1000);
      if (BASS[step]) {
        const freq = BASS[step];
        setTimeout(() => tone(freq, 0.24, 'triangle', 0.13), delay);
      }
      if (LEAD[step]) {
        const freq = LEAD[step];
        setTimeout(() => tone(freq, 0.2, 'square', 0.035), delay);
      }
      if (step % 2 === 0) setTimeout(() => noiseBurst(0.04, 0.03, 6000), delay);
      nextNoteAt += 0.21;
      noteStep++;
    }
  }

  function toggleMute() {
    muted = !muted;
    if (master) master.gain.value = muted ? 0 : 0.5;
    return muted;
  }

  return { unlock, sfx, update, toggleMute, isMuted: () => muted };
}
