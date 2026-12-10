export function engineAudio() {
  let context, master, oscillator, octave, filter, skid;
  function unlock() {
    try {
      if (!context) {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) return;
        context = new AudioContext();
        master = context.createGain();
        master.gain.value = 0;
        master.connect(context.destination);
        filter = context.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 170;
        filter.Q.value = .55;
        filter.connect(master);
        oscillator = context.createOscillator();
        oscillator.type = 'sawtooth';
        octave = context.createOscillator();
        octave.type = 'triangle';
        const mix = context.createGain();
        mix.gain.value = .12;
        oscillator.connect(mix);
        octave.connect(mix);
        mix.connect(filter);
        oscillator.start();
        octave.start();

        const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
        const values = buffer.getChannelData(0);
        for (let index = 0; index < values.length; index++) values[index] = 2 * Math.random() - 1;
        const noise = context.createBufferSource();
        noise.buffer = buffer;
        noise.loop = true;
        const band = context.createBiquadFilter();
        band.type = 'bandpass';
        band.frequency.value = 1240;
        skid = context.createGain();
        skid.gain.value = 0;
        noise.connect(band);
        band.connect(skid);
        skid.connect(master);
        noise.start();
      }
      if (context.state !== 'running') context.resume().catch(() => {});
    } catch {
      context = null;
    }
  }

  function update(race, phase, enabled) {
    if (!context) return;
    const now = context.currentTime;
    const paused = phase === 'paused';
    const drive = phase === 'running' || phase === 'countdown';
    master.gain.setTargetAtTime(enabled && !paused ? drive ? .42 : .10 : 0, now, .07);
    const pace = drive ? race.speed : 0;
    const gear = Math.min(3, Math.floor(pace / 16));
    const tone = 38 + pace * 1.22 - gear * 12;
    oscillator.frequency.setTargetAtTime(tone, now, .13);
    octave.frequency.setTargetAtTime(tone * 2.01, now, .13);
    filter.frequency.setTargetAtTime(110 + pace * 5 + (race.boost > 0 ? 145 : 0), now, .1);
    skid.gain.setTargetAtTime(drive && !paused ? race.impact * .082 + (race.sliding ? .055 : 0) : 0, now, .06);
  }

  function signal(notes) {
    if (!context || !master) return;
    notes.forEach((hz, index) => {
      const start = context.currentTime + index * .105;
      const tone = context.createOscillator();
      const envelope = context.createGain();
      tone.type = 'sine';
      tone.frequency.value = hz;
      envelope.gain.setValueAtTime(.0001, start);
      envelope.gain.exponentialRampToValueAtTime(.22, start + .015);
      envelope.gain.exponentialRampToValueAtTime(.0001, start + .17);
      tone.connect(envelope);
      envelope.connect(master);
      tone.start(start);
      tone.stop(start + .18);
    });
  }

  return { unlock, update, signal };
}
