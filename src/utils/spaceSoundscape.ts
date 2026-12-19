/** A single opt-in Web Audio graph shared by Explore and NOVA. */
export const SOUNDS = ['orbit', 'aurora', 'drift'] as const;
type Scene = (typeof SOUNDS)[number];
type State = { scene: Scene; volume: number; cues: boolean; playing: boolean; unavailable: boolean };
const KEY = 'cosmora.sound.v2';
const defaults: State = { scene: 'orbit', volume: 40, cues: true, playing: false, unavailable: false };
const chords = {
  orbit: [[110, 165, 220, 277.18], [87.31, 130.81, 196, 261.63], [98, 146.83, 220, 293.66]],
  aurora: [[164.81, 246.94, 329.63, 493.88], [146.83, 220, 369.99, 440], [130.81, 196, 329.63, 392]],
  drift: [[65.41, 98, 130.81, 146.83], [55, 82.41, 110, 164.81], [49, 73.42, 146.83, 196]],
};

function read(): State {
  try {
    const { scene, volume, cues } = JSON.parse(localStorage.getItem(KEY) || '{}');
    return {
      ...defaults,
      scene: SOUNDS.includes(scene) ? scene : defaults.scene,
      volume: Number.isFinite(volume) ? Math.min(100, Math.max(0, volume)) : defaults.volume,
      cues: typeof cues === 'boolean' ? cues : defaults.cues,
    };
  } catch { return defaults; }
}

let state = read();
let graph: { ctx: AudioContext; master: GainNode; timer?: number } | null = null;
const listeners = new Set<() => void>();
function update(next: Partial<State>) {
  state = { ...state, ...next };
  const { scene, volume, cues } = state;
  try { localStorage.setItem(KEY, JSON.stringify({ scene, volume, cues })); } catch { /* session only */ }
  listeners.forEach(listener => listener());
}
function note(hz: number, offset: number, attack: number, length: number, amplitude: number) {
  if (!graph) return;
  const { ctx, master } = graph;
  const start = ctx.currentTime + offset;
  const tone = ctx.createOscillator();
  const gain = ctx.createGain();
  tone.frequency.value = hz;
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(amplitude, start + attack);
  gain.gain.exponentialRampToValueAtTime(.00001, start + length);
  tone.connect(gain).connect(master);
  tone.onended = () => { tone.disconnect(); gain.disconnect(); };
  tone.start(start);
  tone.stop(start + length + .02);
}
function playBar(index: number) {
  const frequencies = chords[state.scene][index % 3];
  frequencies.forEach((hz, i) => {
    note(hz, 0, 2.6, 13, .12 / (1 + i * .4));
    note(hz * 1.003, .2, 3.1, 12, .05);
    if (state.scene === 'aurora') note(2 * hz, .35 + i * 1.25, .12, 3, .025);
  });
}

function stop(unavailable = false) {
  const old = graph;
  graph = null;
  if (old) {
    window.clearInterval(old.timer);
    old.master.gain.setTargetAtTime(0, old.ctx.currentTime, .024);
    window.setTimeout(() => { void old.ctx.close().catch(() => {}); }, 150);
    document.removeEventListener('visibilitychange', visibility);
    window.removeEventListener('pagehide', leave);
  }
  update({ playing: false, unavailable });
}
function leave() { stop(); }
function visibility() {
  const active = graph;
  if (!active) return;
  const change = document.hidden ? active.ctx.suspend() : active.ctx.resume();
  void change.catch(() => { if (graph === active) stop(true); });
}
function start() {
  const Audio = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Audio) { update({ unavailable: true }); return; }
  try {
    const ctx = new Audio();
    const master = ctx.createGain();
    graph = { ctx, master };
    master.gain.value = state.volume / 100 * .6;
    master.connect(ctx.destination);
    let bar = 0;
    playBar(bar);
    graph.timer = window.setInterval(() => { if (ctx.state === 'running') playBar(++bar); }, 6500);
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('pagehide', leave);
    update({ playing: true, unavailable: false });
    cue('open');
    void ctx.resume().catch(() => { if (graph?.ctx === ctx) stop(true); });
  } catch { stop(true); }
}

function cue(event: 'open' | 'move' | 'reply') {
  if (!graph || !state.cues || document.hidden) return;
  const tones = event === 'open' ? [392, 587.33, 783.99] : event === 'move' ? [440, 659.26] : [659.26, 880];
  tones.forEach((hz, index) => note(hz, index * .085, .016, .7, .075));
}

export const spaceSoundscape = {
  snapshot: () => state,
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  },
  toggle() { if (graph) stop(); else start(); },
  cue,
  setVolume(volume: number) {
    if (!Number.isFinite(volume)) return;
    update({ volume: Math.max(0, Math.min(100, volume)) });
    if (graph) graph.master.gain.setTargetAtTime(.006 * state.volume, graph.ctx.currentTime, .035);
  },
  setCues(cues: boolean) { update({ cues }); cue('move'); },
  setScene(scene: Scene) {
    if (state.scene === scene) return;
    const playing = state.playing;
    if (playing) stop();
    update({ scene });
    if (playing) start();
  },
};
