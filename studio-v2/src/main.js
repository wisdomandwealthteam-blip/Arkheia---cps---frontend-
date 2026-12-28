import './ui.css';
import dialogueData from './dialogue.json';
import { SensoryController, MOODS } from './sensory.js';
import { createRidgeScene } from './scene.js';
import { createCast } from './characters.js';
import { createBuilder, BLUEPRINT_ORDER } from './builder.js';

const $ = (id) => document.getElementById(id);

const dom = {
  app: $('app'),
  sceneShell: $('scene-shell'),
  canvas: $('ridge-canvas'),
  webglFallback: $('webgl-fallback'),
  loadingVeil: $('loading-veil'),
  lightsToggle: $('lights-toggle'),
  lightsState: $('lights-state'),
  calmToggle: $('calm-toggle'),
  calmState: $('calm-state'),
  controlsToggle: $('controls-toggle'),
  calmPanel: $('calm-panel'),
  controlsClose: $('controls-close'),
  soundToggle: $('sound-toggle'),
  soundState: $('sound-state'),
  volumeSlider: $('volume-slider'),
  volumeOutput: $('volume-output'),
  voiceToggle: $('voice-toggle'),
  voiceState: $('voice-state'),
  voiceHelp: $('voice-help'),
  moodButtons: Array.from(document.querySelectorAll('.mood-button')),
  moodHint: $('mood-hint'),
  buildTotal: $('build-total'),
  tabs: Array.from(document.querySelectorAll('.blueprint-tab')),
  progress: Object.fromEntries(BLUEPRINT_ORDER.map((id) => [id, $(`bp-progress-${id}`)])),
  dots: Object.fromEntries(BLUEPRINT_ORDER.map((id) => [id, $(`bp-dots-${id}`)])),
  buildHint: $('build-hint'),
  placeButton: $('place-button'),
  placeLabel: $('place-label'),
  undoButton: $('undo-button'),
  resetButton: $('reset-button'),
  speakerBadge: $('speaker-badge'),
  speakerName: $('dialogue-speaker'),
  speakerRole: $('dialogue-role'),
  dialogueProgress: $('dialogue-progress'),
  dialogueLine: $('dialogue-line'),
  dialogueCaption: $('dialogue-caption'),
  castChips: Array.from(document.querySelectorAll('.cast-chip')),
  dialogueNext: $('dialogue-next'),
  dialogueNextLabel: $('dialogue-next-label'),
};

const { speakers, lines, sequences } = dialogueData;
const LIGHTS_KEY = 'ridge-builder-lights-v2';

let world = null;
let cast = null;
let builder = null;
let sensory = null;
let readyMarked = false;

let lightsOn = (() => {
  try {
    return window.localStorage.getItem(LIGHTS_KEY) !== 'off';
  } catch {
    return true;
  }
})();

let dialogueQueue = [];
let dialogueIndex = 0;
let currentSequence = 'welcome';
const seenIntros = new Set();
let seenFirstBuild = false;

/* ------------------------------------------------------------------ */
/* Dialogue + captions                                                 */
/* ------------------------------------------------------------------ */

function renderDialogue() {
  const lineId = dialogueQueue[dialogueIndex];
  if (!lineId) return;
  const line = lines[lineId];
  const speaker = speakers[line.speaker];
  if (!line || !speaker) return;

  dom.speakerBadge.textContent = speaker.glyph;
  dom.speakerBadge.style.background = speaker.color;
  dom.speakerName.textContent = speaker.name;
  dom.speakerRole.textContent = speaker.role;
  dom.dialogueLine.textContent = line.text;
  dom.dialogueCaption.textContent = line.caption;
  dom.dialogueProgress.textContent = `${dialogueIndex + 1} / ${dialogueQueue.length}`;

  const atEnd = dialogueIndex >= dialogueQueue.length - 1;
  dom.dialogueNext.disabled = atEnd;
  dom.dialogueNextLabel.textContent = atEnd ? 'Done' : 'Next';
  dom.dialogueNext.setAttribute('aria-label', atEnd ? 'Dialogue line complete' : 'Next dialogue line');

  for (const chip of dom.castChips) {
    chip.classList.toggle('is-speaking', chip.dataset.speaker === line.speaker);
  }

  if (cast) {
    let mode = 'speak';
    if (currentSequence === 'all_complete') mode = 'celebrate';
    else if (line.speaker === 'cat' || line.speaker === 'owl') mode = 'clue';
    cast.react(line.speaker, mode);
  }
  sensory?.speak(line.text);
}

function startDialogue(queue, sequenceName) {
  if (!queue?.length) return;
  dialogueQueue = queue.slice();
  dialogueIndex = 0;
  currentSequence = sequenceName;
  renderDialogue();
}

function showSequence(name) {
  const queue = sequences[name];
  if (!queue?.length) return;
  startDialogue(queue, name);
}

function advanceDialogue() {
  if (dialogueIndex >= dialogueQueue.length - 1) return;
  dialogueIndex += 1;
  renderDialogue();
}

dom.dialogueNext.addEventListener('click', advanceDialogue);
dom.dialogueLine.setAttribute('aria-live', 'polite');

/* ------------------------------------------------------------------ */
/* Builder events + UI sync                                            */
/* ------------------------------------------------------------------ */

function renderDots(id, placed, total) {
  const container = dom.dots[id];
  if (!container) return;
  container.replaceChildren();
  for (let i = 0; i < total; i += 1) {
    const dot = document.createElement('span');
    dot.className = 'bp-dot';
    if (i < placed) dot.classList.add('is-filled');
    else if (i === placed) dot.classList.add('is-next');
    container.append(dot);
  }
}

function handleBuilderChange(state) {
  let placedTotal = 0;
  let totalAll = 0;
  for (const id of BLUEPRINT_ORDER) {
    const total = state.totals[id];
    const placed = state.placed[id];
    placedTotal += placed;
    totalAll += total;
    if (dom.progress[id]) dom.progress[id].textContent = `${placed} / ${total}`;
    renderDots(id, placed, total);
    const tab = dom.tabs.find((item) => item.dataset.blueprint === id);
    if (tab) {
      const selected = state.active === id;
      tab.setAttribute('aria-selected', String(selected));
      tab.classList.toggle('is-complete', state.complete[id]);
      tab.setAttribute('aria-label', `${tab.querySelector('.bp-name')?.textContent || id}, ${placed} of ${total} placed${state.complete[id] ? ', complete' : ''}`);
      if (selected) tab.setAttribute('tabindex', '0');
      else tab.setAttribute('tabindex', '-1');
    }
  }
  dom.buildTotal.textContent = `${placedTotal} / ${totalAll} placed`;
  dom.buildHint.textContent = state.hint;
  dom.placeLabel.textContent = state.addLabel;
  dom.placeButton.disabled = state.activeComplete;
  dom.undoButton.disabled = !state.canUndo;
  dom.resetButton.disabled = !state.canReset;
}

function handleBuilderEvent(event) {
  if (!builder) return;
  switch (event.type) {
    case 'select': {
      if (!seenIntros.has(event.blueprint)) {
        seenIntros.add(event.blueprint);
        showSequence(`${event.blueprint}_intro`);
      } else {
        showSequence(`select_${event.blueprint}`);
      }
      break;
    }
    case 'place': {
      if (event.allComplete) {
        cast?.reactAll('celebrate');
        showSequence('all_complete');
        sensory?.chime('complete');
      } else if (event.justCompleted) {
        showSequence(`${event.blueprint}_done`);
        sensory?.chime('complete');
      } else if (event.remaining === 1) {
        showSequence(`${event.blueprint}_almost`);
        sensory?.chime('snap');
      } else if (!seenFirstBuild) {
        seenFirstBuild = true;
        showSequence('first_build');
        sensory?.chime('snap');
      } else {
        sensory?.chime('snap');
      }
      break;
    }
    case 'undo': {
      showSequence('undo');
      sensory?.chime('undo');
      break;
    }
    case 'reset': {
      showSequence('reset');
      sensory?.chime('reset');
      break;
    }
    default:
      break;
  }
}

for (const tab of dom.tabs) {
  tab.addEventListener('click', () => {
    if (!builder) return;
    const kind = tab.dataset.blueprint;
    const changed = builder.select(kind);
    if (!changed && builder.getState().active === kind) {
      // Re-selecting the active blueprint is a calm no-op.
    }
  });
}

dom.placeButton.addEventListener('click', () => builder?.place());
dom.undoButton.addEventListener('click', () => builder?.undo());
dom.resetButton.addEventListener('click', () => builder?.reset());

/* ------------------------------------------------------------------ */
/* Lights, sensory controls, and calm panel                            */
/* ------------------------------------------------------------------ */

function saveLights() {
  try {
    window.localStorage.setItem(LIGHTS_KEY, lightsOn ? 'on' : 'off');
  } catch {
    // Storage is optional.
  }
}

function syncLightsUI() {
  dom.lightsState.textContent = lightsOn ? 'On' : 'Off';
  dom.lightsToggle.setAttribute('aria-pressed', String(lightsOn));
  dom.lightsToggle.setAttribute('aria-label', `Cabin and lantern lights ${lightsOn ? 'on' : 'off'}. Toggle lights`);
}

function syncSensoryUI(snapshot) {
  dom.calmToggle.setAttribute('aria-pressed', String(snapshot.calm));
  dom.calmState.textContent = snapshot.calm ? 'On' : 'Off';
  dom.calmToggle.setAttribute('aria-label', `Calm mode ${snapshot.calm ? 'on' : 'off'}. Toggle calm mode`);

  dom.soundToggle.setAttribute('aria-pressed', String(snapshot.sound));
  dom.soundState.textContent = snapshot.sound ? 'On' : 'Off';

  const percent = Math.round(snapshot.volume * 100);
  dom.volumeSlider.value = String(percent);
  dom.volumeSlider.style.setProperty('--fill', `${percent}%`);
  dom.volumeSlider.setAttribute('aria-valuetext', `${percent} percent`);
  dom.volumeOutput.textContent = `${percent}%`;

  const voiceAvailable = snapshot.voiceSupported;
  dom.voiceToggle.disabled = !voiceAvailable;
  dom.voiceToggle.setAttribute('aria-pressed', String(snapshot.voice && voiceAvailable));
  dom.voiceState.textContent = voiceAvailable ? (snapshot.voice ? 'On' : 'Off') : 'N/A';
  dom.voiceHelp.textContent = voiceAvailable
    ? 'Reads dialogue aloud. Captions always stay visible.'
    : 'Voice narration is not available in this browser. Captions always stay visible.';

  for (const button of dom.moodButtons) {
    button.setAttribute('aria-pressed', String(button.dataset.mood === snapshot.mood));
  }
  const mood = MOODS.find((item) => item.id === snapshot.mood) || MOODS[0];
  dom.moodHint.textContent = snapshot.reducedMotion
    ? `${mood.hint}. Reduced motion is on for this device.`
    : mood.hint;
}

function setCalmPanelOpen(open, restoreFocus = false) {
  dom.calmPanel.hidden = !open;
  dom.controlsToggle.setAttribute('aria-expanded', String(open));
  if (open) dom.controlsClose.focus({ preventScroll: true });
  else if (restoreFocus) dom.controlsToggle.focus({ preventScroll: true });
}

dom.lightsToggle.addEventListener('click', () => {
  lightsOn = !lightsOn;
  saveLights();
  syncLightsUI();
  world?.setCabinLights(lightsOn);
});

dom.calmToggle.addEventListener('click', () => {
  if (!sensory) return;
  const next = !sensory.snapshot().calm;
  sensory.setCalm(next);
  showSequence(next ? 'calm_on' : 'calm_off');
});

dom.controlsToggle.addEventListener('click', () => setCalmPanelOpen(dom.calmPanel.hidden));
dom.controlsClose.addEventListener('click', () => setCalmPanelOpen(false, true));
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !dom.calmPanel.hidden) setCalmPanelOpen(false, true);
});
document.addEventListener('pointerdown', (event) => {
  if (dom.calmPanel.hidden) return;
  if (dom.calmPanel.contains(event.target) || dom.controlsToggle.contains(event.target)) return;
  setCalmPanelOpen(false);
});

dom.soundToggle.addEventListener('click', () => sensory?.toggle('sound'));
dom.voiceToggle.addEventListener('click', () => {
  if (!sensory) return;
  sensory.toggle('voice');
  if (sensory.snapshot().voice && dialogueQueue.length) {
    const line = lines[dialogueQueue[dialogueIndex]];
    if (line) sensory.speak(line.text);
  }
});
dom.volumeSlider.addEventListener('input', () => {
  sensory?.setVolume(Number(dom.volumeSlider.value) / 100);
});
for (const button of dom.moodButtons) {
  button.addEventListener('click', () => sensory?.setMood(button.dataset.mood));
}

sensory = new SensoryController({
  onChange: (snapshot) => {
    syncSensoryUI(snapshot);
    if (world) {
      world.setCalm(snapshot.calm);
      world.setReducedMotion(snapshot.reducedMotion);
    }
  },
  onMood: (mood) => {
    world?.applyMood(mood);
  },
});
syncSensoryUI(sensory.snapshot());
syncLightsUI();

/* ------------------------------------------------------------------ */
/* Canvas tap-to-snap + hover cursor                                   */
/* ------------------------------------------------------------------ */

let pointerStart = null;

function isGhostHit(event) {
  if (!world || !builder) return false;
  const ghost = builder.getPreviewObject();
  if (!ghost) return false;
  return world.pick(world.ndcFromEvent(event), [ghost]).length > 0;
}

function setupCanvasInput() {
  dom.canvas.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    pointerStart = { id: event.pointerId, x: event.clientX, y: event.clientY };
  });
  dom.canvas.addEventListener('pointerup', (event) => {
    if (!pointerStart || pointerStart.id !== event.pointerId) return;
    const distance = Math.hypot(event.clientX - pointerStart.x, event.clientY - pointerStart.y);
    pointerStart = null;
    if (distance < 8 && builder) builder.pickAt(world.ndcFromEvent(event));
    dom.canvas.style.cursor = 'grab';
  });
  dom.canvas.addEventListener('pointercancel', () => {
    pointerStart = null;
    dom.canvas.style.cursor = 'grab';
  });
  dom.canvas.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse' || event.buttons !== 0) return;
    dom.canvas.style.cursor = isGhostHit(event) ? 'pointer' : 'grab';
  });
  dom.canvas.addEventListener('pointerleave', () => {
    if (!pointerStart) dom.canvas.style.cursor = 'grab';
  });
}

/* ------------------------------------------------------------------ */
/* Scene boot + animation loop                                         */
/* ------------------------------------------------------------------ */

function markReady() {
  if (readyMarked) return;
  readyMarked = true;
  dom.app.dataset.ready = 'true';
  dom.loadingVeil.setAttribute('aria-hidden', 'true');
  dom.loadingVeil.addEventListener('transitionend', () => dom.loadingVeil.remove(), { once: true });
}

function initFallback(reason) {
  console.info('[Ridge Builder] 3D view unavailable; calm fallback shown.', reason?.message || reason || '');
  dom.webglFallback.hidden = false;
  dom.loadingVeil.style.display = 'none';
  dom.app.dataset.ready = 'true';
  for (const tab of dom.tabs) tab.disabled = true;
  dom.placeButton.disabled = true;
  dom.undoButton.disabled = true;
  dom.resetButton.disabled = true;
  dom.buildHint.textContent = 'The 3D valley could not start in this browser. Calm controls and dialogue still work.';
  dom.buildTotal.textContent = '3D view unavailable';
  startDialogue([...sequences.welcome, ...sequences.steps_intro], 'welcome');
  seenIntros.add('steps');
}

let lastFrameTime = 0;

function frame(now) {
  const dt = lastFrameTime ? (now - lastFrameTime) / 1000 : 0.016;
  lastFrameTime = now;
  const time = now / 1000;
  if (world) {
    world.update(dt, time);
    cast?.update(dt, time);
    builder?.update(dt, time);
    world.render();
    markReady();
  }
  window.requestAnimationFrame(frame);
}

function boot() {
  try {
    world = createRidgeScene({
      canvas: dom.canvas,
      container: dom.sceneShell,
      onAsset: (slotName) => console.info(`[Ridge Builder] Loaded optional asset: ${slotName}`),
    });
  } catch (error) {
    initFallback(error);
    window.requestAnimationFrame(frame);
    return;
  }

  const initial = sensory.snapshot();
  world.setCalm(initial.calm);
  world.setReducedMotion(initial.reducedMotion);
  world.applyMood(initial.mood);
  world.onLightsChange = (on) => builder?.setLanternsLit(on);

  cast = createCast({
    world,
    onAsset: (id) => console.info(`[Ridge Builder] Loaded optional character GLB: ${id}`),
  });

  builder = createBuilder({
    world,
    onChange: handleBuilderChange,
    onEvent: handleBuilderEvent,
    onFocus: (kind, point) => cast.setFocus(kind, point),
  });
  builder.setLanternsLit(lightsOn);
  world.setCabinLights(lightsOn);

  window.addEventListener('resize', world.resize);
  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver(() => world.resize());
    observer.observe(dom.sceneShell);
  }
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', world.resize);
  }

  setupCanvasInput();

  // Welcome + first blueprint clue share one calm, user-paced sequence.
  seenIntros.add('steps');
  startDialogue([...sequences.welcome, ...sequences.steps_intro], 'welcome');

  world.ready.catch(() => {});
  window.requestAnimationFrame(frame);
}

boot();
