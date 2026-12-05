/* Background music for the voyage, made in the browser: slow chords, a few soft notes
   and the sound of the water, all generated with Web Audio. There are no audio files.
   Browsers only allow sound after a tap, click or key press, so it starts on the first
   one of those. The button in the top bar switches it off and remembers the choice. */

const KEY = 'voyage-sound';
const hz = (note) => 440 * Math.pow(2, (note - 69) / 12);

// D major: four slow chords (MIDI note numbers, lowest first) and the notes played over them.
const CHORDS = [
  [38, 50, 57, 64, 66],
  [35, 47, 57, 62, 66],
  [43, 50, 59, 62, 66],
  [45, 52, 57, 59, 64],
];
const SCALE = [62, 64, 66, 69, 71, 74, 76, 78, 81];
const STEPS = [-3, -2, -1, -1, 1, 1, 2, 3];
const BAR = 9.5;      // seconds a chord is held
const LEVEL = 0.6;    // overall volume, kept low: it is background

function remembered() {
  try { return localStorage.getItem(KEY); } catch (e) { return null; }
}
function remember(value) {
  try { localStorage.setItem(KEY, value); } catch (e) { /* storage is off, nothing to keep */ }
}

function whiteNoise(ctx, seconds) {
  const n = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, n, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < n; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

// A long, soft room: noise that dies away.
function roomTail(ctx, seconds) {
  const n = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2.8);
  }
  return buffer;
}

function createSound() {
  const AC = window.AudioContext || window.webkitAudioContext;
  const button = document.getElementById('sound');
  const label = button ? button.querySelector('.sound-t') : null;
  const hint = document.getElementById('hint-sound');

  if (hint && window.matchMedia('(pointer: coarse)').matches) hint.textContent = 'Tap anywhere for sound';

  let ctx = null;
  let master = null;
  let padBus = null;
  let padFilter = null;
  let pluckBus = null;
  let waterGain = null;
  let rainGain = null;
  let meter = null;

  let wanted = remembered() !== 'off';
  let playing = false;
  let away = false;
  let chordTimer = 0;
  let pluckTimer = 0;
  let sleepTimer = 0;
  let step = 0;
  let degree = 4;
  let tunedAt = 0;
  const now = { rain: 0, water: 0, rough: 0, sea: 0 };

  function show() {
    if (hint) hint.hidden = !AC || !wanted || playing;
    if (!button) return;
    button.hidden = !AC;
    button.classList.toggle('is-on', playing);
    button.classList.toggle('is-waiting', wanted && !playing);
    button.setAttribute('aria-pressed', String(playing));
    if (label) label.textContent = playing ? 'Sound on' : 'Sound off';
  }

  function build() {
    ctx = new AC();

    master = ctx.createGain();
    master.gain.value = 0;
    const squeeze = ctx.createDynamicsCompressor();
    squeeze.threshold.value = -20;
    squeeze.knee.value = 18;
    squeeze.ratio.value = 3;
    squeeze.attack.value = 0.03;
    squeeze.release.value = 0.5;
    meter = ctx.createAnalyser();
    meter.fftSize = 2048;
    master.connect(squeeze);
    squeeze.connect(meter);
    meter.connect(ctx.destination);

    const room = ctx.createConvolver();
    room.buffer = roomTail(ctx, 3.8);
    const wet = ctx.createGain();
    wet.gain.value = 0.55;
    room.connect(wet);
    wet.connect(master);

    // Chords go through a low-pass filter that opens up as the river reaches the sea.
    padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = 760;
    padFilter.Q.value = 0.3;
    padBus = ctx.createGain();
    padBus.connect(padFilter);
    padFilter.connect(master);
    padFilter.connect(room);

    pluckBus = ctx.createGain();
    pluckBus.gain.value = 0.8;
    pluckBus.connect(master);
    pluckBus.connect(room);

    // One loop of noise makes both the river and the rain.
    const hiss = ctx.createBufferSource();
    hiss.buffer = whiteNoise(ctx, 4);
    hiss.loop = true;

    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 480;
    band.Q.value = 0.45;
    const soft = ctx.createBiquadFilter();
    soft.type = 'lowpass';
    soft.frequency.value = 1500;
    waterGain = ctx.createGain();
    waterGain.gain.value = 0;
    hiss.connect(band);
    band.connect(soft);
    soft.connect(waterGain);
    waterGain.connect(master);

    const swell = ctx.createOscillator();
    swell.frequency.value = 0.09;
    const depth = ctx.createGain();
    depth.gain.value = 170;
    swell.connect(depth);
    depth.connect(band.frequency);
    swell.start();

    const thin = ctx.createBiquadFilter();
    thin.type = 'highpass';
    thin.frequency.value = 2800;
    rainGain = ctx.createGain();
    rainGain.gain.value = 0;
    hiss.connect(thin);
    thin.connect(rainGain);
    rainGain.connect(master);
    hiss.start();

    ctx.onstatechange = () => {
      if (ctx.state === 'running') run();
    };
  }

  function chord() {
    if (!playing) return;
    const t = ctx.currentTime + 0.05;
    const notes = CHORDS[step % CHORDS.length];
    step++;
    notes.forEach((note, i) => {
      const peak = i === 0 ? 0.11 : 0.05;
      const voice = ctx.createGain();
      voice.gain.setValueAtTime(0.0001, t);
      voice.gain.linearRampToValueAtTime(peak, t + 3.2);
      voice.gain.setValueAtTime(peak, t + BAR - 0.5);
      voice.gain.linearRampToValueAtTime(0.0001, t + BAR + 4.5);
      voice.connect(padBus);
      for (const [type, cents, level] of [['sine', -5, 1], ['triangle', 6, 0.45]]) {
        const osc = ctx.createOscillator();
        osc.type = type;
        osc.frequency.value = hz(note);
        osc.detune.value = cents;
        const mix = ctx.createGain();
        mix.gain.value = level;
        osc.connect(mix);
        mix.connect(voice);
        osc.start(t);
        osc.stop(t + BAR + 4.8);
      }
    });
    chordTimer = setTimeout(chord, BAR * 1000);
  }

  function pluck() {
    if (!playing) return;
    const t = ctx.currentTime + 0.03;
    degree += STEPS[Math.floor(Math.random() * STEPS.length)];
    if (degree < 0) degree = 1;
    if (degree > SCALE.length - 1) degree = SCALE.length - 2;
    const f = hz(SCALE[degree]);
    const peak = 0.06 + Math.random() * 0.05;

    const voice = ctx.createGain();
    voice.gain.setValueAtTime(0.0001, t);
    voice.gain.exponentialRampToValueAtTime(peak, t + 0.014);
    voice.gain.exponentialRampToValueAtTime(0.0001, t + 3.2);
    if (ctx.createStereoPanner) {
      const pan = ctx.createStereoPanner();
      pan.pan.value = Math.random() * 1.2 - 0.6;
      voice.connect(pan);
      pan.connect(pluckBus);
    } else {
      voice.connect(pluckBus);
    }

    const body = ctx.createOscillator();
    body.type = 'sine';
    body.frequency.value = f;
    body.connect(voice);
    body.start(t);
    body.stop(t + 3.4);

    // A quiet octave above gives the note its bell.
    const ring = ctx.createOscillator();
    ring.type = 'sine';
    ring.frequency.value = f * 2;
    const ringGain = ctx.createGain();
    ringGain.gain.setValueAtTime(0.22, t);
    ringGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    ring.connect(ringGain);
    ringGain.connect(voice);
    ring.start(t);
    ring.stop(t + 1.0);

    // Notes come a little quicker in the rapids.
    const gap = (1500 + Math.random() * 3300) * (1 - 0.45 * now.rough);
    pluckTimer = setTimeout(pluck, gap);
  }

  function tune() {
    const t = ctx.currentTime;
    waterGain.gain.setTargetAtTime(0.07 * now.water + 0.12 * now.rough, t, 0.7);
    rainGain.gain.setTargetAtTime(0.016 * now.rain, t, 0.7);
    padFilter.frequency.setTargetAtTime(760 + 240 * now.water + 900 * now.sea, t, 1.5);
  }

  function run() {
    if (playing || !wanted || away || !ctx || ctx.state !== 'running') return;
    playing = true;
    clearTimeout(sleepTimer);
    disarm();
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setTargetAtTime(LEVEL, ctx.currentTime, 0.9);
    tune();
    chord();
    pluckTimer = setTimeout(pluck, 2600);
    show();
  }

  function start() {
    if (!AC) return;
    if (!ctx) build();
    const waking = ctx.resume();
    if (waking && waking.catch) waking.catch(() => {});
    run();
    show();
  }

  function rest() {
    if (!playing) {
      show();
      return;
    }
    playing = false;
    clearTimeout(chordTimer);
    clearTimeout(pluckTimer);
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setTargetAtTime(0, ctx.currentTime, 0.22);
    sleepTimer = setTimeout(() => {
      if (!playing) ctx.suspend();
    }, 1400);
    show();
  }

  // The first tap, click or key press anywhere starts the music.
  const EVENTS = ['pointerup', 'touchend', 'click', 'keydown'];
  const wake = (e) => {
    if (button && e.target instanceof Node && button.contains(e.target)) return;
    if (wanted && !away) start();
  };
  function disarm() {
    for (const name of EVENTS) window.removeEventListener(name, wake, true);
  }
  if (AC) for (const name of EVENTS) window.addEventListener(name, wake, true);

  if (button) {
    button.addEventListener('click', () => {
      if (playing) {
        wanted = false;
        remember('off');
        rest();
      } else {
        wanted = true;
        remember('on');
        start();
      }
    });
  }

  document.addEventListener('visibilitychange', () => {
    away = document.hidden;
    if (away) rest();
    else if (wanted && ctx) start();
  });

  show();

  return {
    // Called every frame with how much rain, river, rough water and open sea there is (0 to 1).
    mood(rain, water, rough, sea) {
      now.rain = rain;
      now.water = water;
      now.rough = rough;
      now.sea = sea;
      if (!playing) return;
      const t = performance.now();
      if (t - tunedAt < 240) return;
      tunedAt = t;
      tune();
    },
    // How loud the output is right now (0 to 1), for checking that it plays.
    level() {
      if (!meter || !playing) return 0;
      const data = new Float32Array(meter.fftSize);
      meter.getFloatTimeDomainData(data);
      let sum = 0;
      for (let i = 0; i < data.length; i++) sum += data[i] * data[i];
      return Math.sqrt(sum / data.length);
    },
    get playing() {
      return playing;
    },
  };
}

export const sound = createSound();
