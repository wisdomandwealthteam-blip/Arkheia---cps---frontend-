import { BLUEPRINT_ORDER, BLUEPRINTS, FREEFORM_PIECES } from './builder.js';

const $ = (id) => document.getElementById(id);

/**
 * hud-actions.js — tactile bottom action bar, minimal freeform palette drawer,
 * and live companion reaction bubbles. Kept out of scene.js on purpose.
 * Zero timers: bubbles and drawer state are advanced by the render loop / events.
 */

const kindLabel = (kind) => (
  FREEFORM_PIECES[kind]?.label
  || BLUEPRINTS[kind]?.short
  || (kind ? kind.replace(/-/g, ' ') : 'piece')
);

export function createHudActions({
  getWorld = () => null,
  getCast = () => null,
  getBuilder = () => null,
  dialogueData = {},
  getLightsOn = () => true,
  onLightsToggle = () => {},
} = {}) {
  const dom = {
    bottomHud: document.querySelector('.hud-bottom'),
    buildTotal: $('build-total'),
    buildHint: $('build-hint'),
    tabs: Array.from(document.querySelectorAll('.blueprint-tab')),
    tabFree: $('tab-free'),
    progress: {
      steps: $('bp-progress-steps'),
      bridge: $('bp-progress-bridge'),
      lanterns: $('bp-progress-lanterns'),
      free: $('bp-progress-free'),
    },
    placeButton: $('place-button'),
    placeLabel: $('place-label'),
    rotateButton: $('rotate-button'),
    liftButton: $('lift-button'),
    lowerButton: $('lower-button'),
    undoButton: $('undo-button'),
    undoLabel: $('undo-label'),
    resetButton: $('reset-button'),
    lightsToggle: $('lights-toggle'),
    lightsLabel: $('lights-label'),
    drawer: $('palette-drawer'),
    paletteClose: $('palette-close'),
    paletteItems: Array.from(document.querySelectorAll('.palette-item')),
    bubble: $('reaction-bubble'),
    bubbleAvatar: $('reaction-avatar'),
    bubbleSpeaker: $('reaction-speaker'),
    bubbleText: $('reaction-text'),
  };

  const { speakers = {}, bubbles = {}, clues = {} } = dialogueData;

  let lightsOn = Boolean(getLightsOn());
  let drawerOpen = false;
  let fallback = false;
  let bubbleTime = 0;
  let bubbleSpeaker = null;
  let foreverPlaceIndex = 0;
  const clueIndices = new Map();

  /* ------------------------------------------------------------------ */
  /* Freeform palette drawer                                             */
  /* ------------------------------------------------------------------ */

  function setDrawerOpen(open, restoreFocus = false) {
    const next = Boolean(open) && !fallback;
    if (next === drawerOpen) {
      if (!next && restoreFocus) dom.tabFree?.focus({ preventScroll: true });
      return;
    }
    drawerOpen = next;
    dom.drawer.hidden = !drawerOpen;
    dom.tabFree?.setAttribute('aria-expanded', String(drawerOpen));
    if (drawerOpen) {
      const target = dom.paletteItems.find((item) => item.getAttribute('aria-pressed') === 'true')
        || dom.paletteItems[0]
        || dom.paletteClose;
      target?.focus({ preventScroll: true });
    } else if (restoreFocus) {
      dom.tabFree?.focus({ preventScroll: true });
    }
  }

  /* ------------------------------------------------------------------ */
  /* Reaction bubble (projected above the speaker, advanced by dt)       */
  /* ------------------------------------------------------------------ */

  function hideBubble() {
    bubbleTime = 0;
    bubbleSpeaker = null;
    if (dom.bubble) {
      dom.bubble.hidden = true;
      dom.bubble.classList.remove('is-popping');
    }
  }

  function positionBubble() {
    if (!dom.bubble || dom.bubble.hidden || !bubbleSpeaker) return;
    const world = getWorld();
    const cast = getCast();
    if (!world || !cast) return;
    const anchor = cast.getBubbleAnchor(bubbleSpeaker);
    if (!anchor) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const projected = anchor.clone().project(world.camera);
    let x = (projected.x * 0.5 + 0.5) * vw;
    let y = (-projected.y * 0.5 + 0.5) * vh;
    if (!Number.isFinite(x) || !Number.isFinite(y) || projected.z > 1) {
      x = vw / 2;
      y = vh * 0.4;
    }
    const width = dom.bubble.offsetWidth || 240;
    const half = Math.min(width / 2 + 6, vw / 2 - 8);
    x = Math.min(vw - half, Math.max(half, x));

    const hudRect = dom.bottomHud?.getBoundingClientRect();
    const ceiling = hudRect && hudRect.top > 96 ? hudRect.top - 10 : vh - 16;
    const maxY = Math.max(104, Math.min(vh - 16, ceiling));
    const minY = Math.min(150, maxY);
    y = Math.min(maxY, Math.max(minY, y));

    dom.bubble.style.left = `${x.toFixed(1)}px`;
    dom.bubble.style.top = `${y.toFixed(1)}px`;
  }

  function showBubble(speakerId, line, duration = 3.2) {
    const speaker = speakers[speakerId];
    if (!dom.bubble || !speaker || !line?.text) return;
    bubbleSpeaker = speakerId;
    bubbleTime = duration;
    dom.bubbleAvatar.textContent = speaker.glyph;
    dom.bubbleAvatar.style.background = speaker.color;
    dom.bubbleSpeaker.textContent = speaker.name;
    dom.bubbleText.textContent = line.text;
    dom.bubble.hidden = false;
    dom.bubble.classList.remove('is-popping');
    void dom.bubble.offsetWidth;
    dom.bubble.classList.add('is-popping');
    positionBubble();
  }

  function reactForeverPlace() {
    const list = bubbles.forever?.place;
    if (!Array.isArray(list) || !list.length) return;
    const line = list[foreverPlaceIndex % list.length];
    foreverPlaceIndex += 1;
    showBubble('forever', line, 3.0);
  }

  function pickContext(state) {
    if (!state) return 'steps';
    if (state.allComplete) return 'complete';
    if (state.mode === 'free') return 'free';
    if (state.active && state.complete && !state.complete[state.active]) return state.active;
    for (const id of BLUEPRINT_ORDER) {
      if (!state.complete?.[id]) return id;
    }
    return 'complete';
  }

  function tapClue(speakerId) {
    const clueSet = clues[speakerId];
    if (!clueSet) return;
    const state = getBuilder()?.getState?.() || null;
    const context = pickContext(state);
    const list = Array.isArray(clueSet[context]) && clueSet[context].length
      ? clueSet[context]
      : (clueSet.steps || []);
    if (!list.length) return;
    const key = `${speakerId}:${context}`;
    const index = clueIndices.get(key) || 0;
    clueIndices.set(key, index + 1);
    showBubble(speakerId, list[index % list.length], 3.8);
    getCast()?.tap(speakerId, 'clue');
  }

  /* ------------------------------------------------------------------ */
  /* State sync                                                          */
  /* ------------------------------------------------------------------ */

  function syncLights(nextLightsOn) {
    lightsOn = Boolean(nextLightsOn ?? getLightsOn());
    if (!dom.lightsToggle) return;
    dom.lightsToggle.setAttribute('aria-pressed', String(lightsOn));
    if (dom.lightsLabel) dom.lightsLabel.textContent = lightsOn ? 'Lights On' : 'Lights Off';
    dom.lightsToggle.setAttribute('aria-label', `Cabin and lantern lights ${lightsOn ? 'on' : 'off'}. Toggle lights`);
    dom.lightsToggle.title = `Cabin and lantern lights ${lightsOn ? 'on' : 'off'}`;
  }

  function sync(state, nextLightsOn) {
    syncLights(nextLightsOn);
    if (fallback || !state) return;

    let guidedPlaced = 0;
    let guidedTotal = 0;
    for (const id of BLUEPRINT_ORDER) {
      const placed = state.placed[id];
      const total = state.totals[id];
      guidedPlaced += placed;
      guidedTotal += total;
      if (dom.progress[id]) dom.progress[id].textContent = `${placed} / ${total}`;
      const tab = dom.tabs.find((item) => item.dataset.blueprint === id);
      if (tab) {
        const selected = state.mode === 'guided' && state.active === id;
        tab.setAttribute('aria-selected', String(selected));
        tab.classList.toggle('is-complete', Boolean(state.complete[id]));
        tab.setAttribute('aria-label', `${tab.querySelector('.bp-name')?.textContent || id}, ${placed} of ${total} placed${state.complete[id] ? ', complete' : ''}`);
      }
    }

    if (dom.buildTotal) {
      dom.buildTotal.textContent = `${guidedPlaced} / ${guidedTotal} guided${state.freeformCount ? ` · ${state.freeformCount} free` : ''}`;
    }
    if (dom.buildHint) dom.buildHint.textContent = state.hint;

    const freeSelected = state.mode === 'free';
    if (dom.tabFree) {
      dom.tabFree.setAttribute('aria-selected', String(freeSelected));
      dom.tabFree.setAttribute('aria-expanded', String(drawerOpen));
      dom.tabFree.setAttribute('aria-label', `Free build, ${state.freeformCount} freeform piece${state.freeformCount === 1 ? '' : 's'} placed${freeSelected ? ', active' : ''}`);
    }
    if (dom.progress.free) {
      if (freeSelected) {
        dom.progress.free.textContent = FREEFORM_PIECES[state.freeform]?.short || 'Free';
      } else {
        dom.progress.free.textContent = state.freeformCount ? `${state.freeformCount} placed` : '6 pieces';
      }
    }
    for (const item of dom.paletteItems) {
      item.setAttribute('aria-pressed', String(freeSelected && state.freeform === item.dataset.freeform));
    }

    const hasTarget = Boolean(state.hasPreview || state.selectedId);
    const selectedKind = state.selectedId ? kindLabel(state.selectedKind) : null;

    if (dom.placeButton) {
      dom.placeButton.disabled = !state.hasPreview;
      const placeName = state.mode === 'free'
        ? kindLabel(state.freeform)
        : (state.activeKind || 'piece');
      dom.placeButton.setAttribute('aria-label', state.hasPreview
        ? `Place ${placeName} at the golden glow`
        : 'No preview to place');
      dom.placeButton.title = state.hasPreview ? `Place ${placeName} at the golden glow` : 'No preview to place';
    }
    if (dom.placeLabel) dom.placeLabel.textContent = 'Place';

    if (dom.rotateButton) {
      dom.rotateButton.disabled = !hasTarget;
      dom.rotateButton.setAttribute('aria-label', state.selectedId
        ? `Rotate selected ${selectedKind} 45 degrees`
        : 'Rotate preview 45 degrees');
    }
    if (dom.liftButton) {
      dom.liftButton.disabled = !hasTarget || state.activeLift >= state.liftMax - 0.001;
      dom.liftButton.setAttribute('aria-label', state.selectedId
        ? `Lift selected ${selectedKind}`
        : 'Lift preview gently');
    }
    if (dom.lowerButton) {
      dom.lowerButton.disabled = !hasTarget || state.activeLift <= state.liftMin + 0.001;
      dom.lowerButton.setAttribute('aria-label', state.selectedId
        ? `Lower selected ${selectedKind}`
        : 'Lower preview gently');
    }
    if (dom.undoButton) {
      dom.undoButton.disabled = !state.canUndo && !state.selectedId;
      const label = state.selectedId ? 'Remove' : 'Undo';
      if (dom.undoLabel) dom.undoLabel.textContent = label;
      dom.undoButton.setAttribute('aria-label', state.selectedId
        ? `Remove selected ${selectedKind}`
        : 'Undo last placement');
      dom.undoButton.title = state.selectedId
        ? `Remove selected ${selectedKind}`
        : 'Undo last placement';
    }
    if (dom.resetButton) dom.resetButton.disabled = !state.canReset;
  }

  /* ------------------------------------------------------------------ */
  /* Events                                                              */
  /* ------------------------------------------------------------------ */

  dom.placeButton?.addEventListener('click', () => getBuilder()?.place());
  dom.rotateButton?.addEventListener('click', () => getBuilder()?.rotate());
  dom.liftButton?.addEventListener('click', () => getBuilder()?.lift(0.25));
  dom.lowerButton?.addEventListener('click', () => getBuilder()?.lift(-0.25));
  dom.undoButton?.addEventListener('click', () => getBuilder()?.removeSelected());
  dom.resetButton?.addEventListener('click', () => getBuilder()?.reset());
  dom.lightsToggle?.addEventListener('click', () => onLightsToggle?.());

  for (const tab of dom.tabs) {
    tab.addEventListener('click', () => {
      if (fallback) return;
      const kind = tab.dataset.blueprint;
      if (kind === 'free') {
        setDrawerOpen(!drawerOpen, true);
        return;
      }
      if (drawerOpen) setDrawerOpen(false);
      getBuilder()?.select(kind);
    });
  }

  for (const item of dom.paletteItems) {
    item.addEventListener('click', () => {
      if (fallback) return;
      const kind = item.dataset.freeform;
      if (!kind) return;
      getBuilder()?.selectFreeform(kind);
      setDrawerOpen(false, true);
    });
  }

  dom.paletteClose?.addEventListener('click', () => setDrawerOpen(false, true));

  const tablist = document.querySelector('.blueprint-tabs');
  tablist?.addEventListener('keydown', (event) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    const enabled = dom.tabs.filter((tab) => !tab.disabled);
    const current = enabled.indexOf(document.activeElement);
    if (current < 0) return;
    event.preventDefault();
    let nextIndex = current;
    if (event.key === 'ArrowLeft') nextIndex = (current - 1 + enabled.length) % enabled.length;
    else if (event.key === 'ArrowRight') nextIndex = (current + 1) % enabled.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = enabled.length - 1;
    enabled[nextIndex]?.focus();
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && drawerOpen) setDrawerOpen(false, true);
  });

  document.addEventListener('pointerdown', (event) => {
    if (!drawerOpen) return;
    if (dom.drawer?.contains(event.target) || dom.tabFree?.contains(event.target)) return;
    setDrawerOpen(false);
  });

  /* ------------------------------------------------------------------ */
  /* Public API                                                          */
  /* ------------------------------------------------------------------ */

  function setFallback() {
    fallback = true;
    drawerOpen = false;
    if (dom.drawer) dom.drawer.hidden = true;
    dom.tabFree?.setAttribute('aria-expanded', 'false');
    const controls = [
      dom.placeButton, dom.rotateButton, dom.liftButton, dom.lowerButton,
      dom.undoButton, dom.resetButton, dom.lightsToggle,
      ...dom.tabs, ...dom.paletteItems,
    ];
    for (const control of controls) {
      if (control) control.disabled = true;
    }
    hideBubble();
  }

  function update(dt) {
    if (bubbleTime <= 0) return;
    const step = Number.isFinite(dt) && dt > 0 ? dt : 0;
    bubbleTime = Math.max(0, bubbleTime - step);
    if (bubbleTime <= 0) {
      hideBubble();
      return;
    }
    positionBubble();
  }

  syncLights(getLightsOn());

  return {
    sync,
    update,
    reactForeverPlace,
    tapClue,
    hideBubble,
    setDrawerOpen,
    setFallback,
    isDrawerOpen: () => drawerOpen,
  };
}

export default createHudActions;
