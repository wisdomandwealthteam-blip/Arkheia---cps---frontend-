import './ui.css';
import dialogueData from './dialogue.json';
import { SensoryController, MOODS } from './sensory.js';
import { createRidgeScene } from './scene.js';
import { createCast } from './characters.js';
import { createBuilder } from './builder.js';
import { createHudActions } from './hud-actions.js';

const $ = (id) => document.getElementById(id);

const dom = {
  app: $('app'),
  sceneShell: $('scene-shell'),
  canvas: $('ridge-canvas'),
  webglFallback: $('webgl-fallback'),
  loadingVeil: $('loading-veil'),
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
  buildHint: $('build-hint'),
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
let hudActions = null;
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

function handleBuilderChange(state) {
  hudActions?.sync(state, lightsOn);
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
      // Gentle wood/stone snap on every placement.
      sensory?.snap(event.sound);
      if (event.allComplete) {
        cast?.reactAll('celebrate');
        showSequence('all_complete');
        sensory?.chime('complete');
      } else if (event.justCompleted) {
        showSequence(`${event.blueprint}_done`);
        sensory?.chime('complete');
      } else if (event.mode === 'guided' && event.remaining === 1) {
        showSequence(`${event.blueprint}_almost`);
      } else if (!seenFirstBuild) {
        seenFirstBuild = true;
        showSequence('first_build');
      }
      // Live companion reaction: every Place (guided or freeform) sends Forever
      // dashing toward the new piece with a short bubble line.
      cast?.reactToPlace({ point: { x: event.x, y: event.y, z: event.z }, kind: event.kind });
      hudActions?.reactForeverPlace();
      break;
    }
    case 'undo':
    case 'remove': {
      showSequence('undo');
      sensory?.chime('undo');
      break;
    }
    case 'reset': {
      showSequence('reset');
      sensory?.chime('reset');
      hudActions?.hideBubble();
      break;
    }
    default:
      break;
  }
}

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
  hudActions?.sync(builder?.getState() ?? null, lightsOn);
}

function toggleLights() {
  lightsOn = !lightsOn;
  saveLights();
  world?.setCabinLights(lightsOn);
  syncLightsUI();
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

hudActions = createHudActions({
  getWorld: () => world,
  getCast: () => cast,
  getBuilder: () => builder,
  dialogueData,
  getLightsOn: () => lightsOn,
  onLightsToggle: toggleLights,
});

syncSensoryUI(sensory.snapshot());
syncLightsUI();

/* ------------------------------------------------------------------ */
/* Canvas tap-to-snap + hover cursor                                   */
/* ------------------------------------------------------------------ */

let pointerStart = null;
const activePointers = new Set();
let multiTouchGesture = false;

function pickPlacedAt(ndc) {
  if (!world || !builder) return false;
  return world.pick(ndc, [builder.getPlacedGroup()]).length > 0;
}

function handleCanvasTap(event) {
  if (!world || !builder) return;
  const ndc = world.ndcFromEvent(event);
  const state = builder.getState();

  // Cat and Owl are gentle clue friends: tapping them always wins.
  const clueSpeaker = cast?.pickAt(ndc);
  if (clueSpeaker) {
    hudActions?.tapClue(clueSpeaker);
    return;
  }

  // Guided mode: tapping the golden preview drops the piece into place.
  if (state.mode === 'guided' && builder.pickAt(ndc)) return;

  // Tapping a placed piece selects it for rotate / lift / remove.
  if (builder.selectAt(ndc)) return;

  // Freeform mode: tapping open ground moves the golden glow there.
  if (state.mode === 'free') {
    builder.moveCursorToNdc(ndc);
    return;
  }

  builder.clearSelection();
}

function updateHoverCursor(event) {
  if (!world || !builder) return;
  const ndc = world.ndcFromEvent(event);
  const state = builder.getState();
  if (state.mode === 'free') {
    builder.moveCursorToNdc(ndc, { silent: true, persist: false });
  }
  if (cast?.pickAt(ndc)) {
    dom.canvas.style.cursor = 'pointer';
    return;
  }
  if (state.mode === 'guided') {
    const ghost = builder.getPreviewObject();
    if (ghost && world.pick(ndc, [ghost]).length) {
      dom.canvas.style.cursor = 'pointer';
      return;
    }
  }
  if (pickPlacedAt(ndc)) {
    dom.canvas.style.cursor = 'pointer';
    return;
  }
  dom.canvas.style.cursor = state.mode === 'free' ? 'crosshair' : 'grab';
}

function setupCanvasInput() {
  dom.canvas.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    activePointers.add(event.pointerId);
    if (activePointers.size > 1) {
      // A second finger means orbit/zoom, never a tap-to-place.
      multiTouchGesture = true;
      pointerStart = null;
      return;
    }
    pointerStart = { id: event.pointerId, x: event.clientX, y: event.clientY };
  });
  dom.canvas.addEventListener('pointerup', (event) => {
    activePointers.delete(event.pointerId);
    if (multiTouchGesture) {
      if (activePointers.size === 0) multiTouchGesture = false;
      pointerStart = null;
      dom.canvas.style.cursor = 'grab';
      return;
    }
    if (!pointerStart || pointerStart.id !== event.pointerId) return;
    const distance = Math.hypot(event.clientX - pointerStart.x, event.clientY - pointerStart.y);
    pointerStart = null;
    if (distance < 8) handleCanvasTap(event);
    dom.canvas.style.cursor = 'grab';
  });
  dom.canvas.addEventListener('pointercancel', (event) => {
    activePointers.delete(event.pointerId);
    if (activePointers.size === 0) multiTouchGesture = false;
    pointerStart = null;
    dom.canvas.style.cursor = 'grab';
  });
  dom.canvas.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse' || event.buttons !== 0) return;
    updateHoverCursor(event);
  });
  dom.canvas.addEventListener('pointerleave', () => {
    if (activePointers.size === 0) dom.canvas.style.cursor = 'grab';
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
  hudActions?.setFallback();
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
    builder?.setGlowScale(world.environment?.glowScale ?? 1);
    cast?.update(dt, time);
    builder?.update(dt, time);
    hudActions?.update(dt);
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
  hudActions.sync(builder.getState(), lightsOn);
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
