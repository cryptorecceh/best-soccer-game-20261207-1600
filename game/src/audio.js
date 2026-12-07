// Every sound is synthesized with WebAudio: no audio files, no network.
// The context is created lazily on the first user gesture (browsers block
// audio before one) and every call is guarded, so a headless run or a
// browser without audio never breaks the game.

export function createAudio() {
  let context = null;
  let master = null;
  let crowd = null;
  let crowdGain = null;

  function ensure() {
    if (context !== null) return context !== false;
    try {
      const Ctor = window.AudioContext ?? window.webkitAudioContext;
      if (!Ctor) {
        context = false;
        return false;
      }
      context = new Ctor();
      master = context.createGain();
      master.gain.value = 0.5;
      master.connect(context.destination);
      // The crowd is a looped noise buffer through a lowpass, kept quiet
      // and swelled on goals by cheer().
      const length = context.sampleRate * 2;
      const buffer = context.createBuffer(1, length, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      crowdGain = context.createGain();
      crowdGain.gain.value = 0.0;
      source.connect(filter);
      filter.connect(crowdGain);
      crowdGain.connect(master);
      source.start();
      crowd = { source, filter };
      return true;
    } catch {
      context = false;
      return false;
    }
  }

  function resume() {
    if (ensure() && context.state === 'suspended') context.resume().catch(() => {});
  }

  /** A short thump: a sine that drops from 160 Hz to 60 Hz. */
  function kick(power = 1) {
    if (!ensure()) return;
    resume();
    const t = context.currentTime;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(160, t);
    osc.frequency.exponentialRampToValueAtTime(60, t + 0.09);
    gain.gain.setValueAtTime(0.35 * power, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t);
    osc.stop(t + 0.13);
  }

  /** A referee whistle: a square wave with a fast vibrato, `long` for full time. */
  function whistle(kind) {
    if (!ensure()) return;
    resume();
    const t = context.currentTime;
    const blasts = kind === 'long' ? [0, 0.45, 0.9] : kind === 'double' ? [0, 0.28] : [0];
    const dur = kind === 'long' ? 0.4 : 0.18;
    for (const offset of blasts) {
      const osc = context.createOscillator();
      const gain = context.createGain();
      const lfo = context.createOscillator();
      const lfoGain = context.createGain();
      osc.type = 'square';
      osc.frequency.value = 2200;
      lfo.type = 'sine';
      lfo.frequency.value = 32;
      lfoGain.gain.value = 120;
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);
      gain.gain.setValueAtTime(0.0001, t + offset);
      gain.gain.exponentialRampToValueAtTime(0.12, t + offset + 0.02);
      gain.gain.setValueAtTime(0.12, t + offset + dur - 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, t + offset + dur);
      osc.connect(gain);
      gain.connect(master);
      osc.start(t + offset);
      osc.stop(t + offset + dur + 0.02);
      lfo.start(t + offset);
      lfo.stop(t + offset + dur + 0.02);
    }
  }

  /** The crowd swells, then settles back to a murmur. */
  function cheer() {
    if (!ensure()) return;
    resume();
    const t = context.currentTime;
    crowdGain.gain.cancelScheduledValues(t);
    crowdGain.gain.setValueAtTime(crowdGain.gain.value, t);
    crowdGain.gain.linearRampToValueAtTime(0.5, t + 0.15);
    crowdGain.gain.exponentialRampToValueAtTime(0.06, t + 2.2);
  }

  /** A metallic clang for a shot off the woodwork. */
  function post() {
    if (!ensure()) return;
    resume();
    const t = context.currentTime;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = 'square';
    osc.frequency.value = 620;
    gain.gain.setValueAtTime(0.16, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t);
    osc.stop(t + 0.36);
  }

  /** A tiny UI blip for menu moves and confirms. */
  function click() {
    if (!ensure()) return;
    resume();
    const t = context.currentTime;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = 'sine';
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.1, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t);
    osc.stop(t + 0.07);
  }

  /** The crowd murmur follows the match state: louder while play runs. */
  function setMurmur(level) {
    if (!ensure() || !crowdGain) return;
    const t = context.currentTime;
    crowdGain.gain.cancelScheduledValues(t);
    crowdGain.gain.linearRampToValueAtTime(level, t + 0.5);
  }

  return { resume, kick, whistle, cheer, post, click, setMurmur };
}
