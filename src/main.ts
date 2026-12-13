import './styles.css';
import { choose, discoverEnding, followLoop, getScene, loadProgress, memoryNotes, restart, retry, saveProgress, sceneOf, startProgress, totalEndings, type Progress } from './story';
import { adventureChoices, requiresDuel, stages } from './scene-stage';
import { loadLevel } from './levels';
import { GameAudio } from './audio';
import { choiceButton, element, renderBlock } from './ui';
import { bindWorldPointer } from './touch';
import type { MarkerPosition, World, WorldStatus } from './world';
import type { DuelAction } from './combat';

declare global { interface Window { __ready: boolean } }

const game = element('game');
const viewport = element('viewport');
const worldMarker = element<HTMLButtonElement>('world-marker');
const sceneIndex = element('scene-index');
const title = element('scene-title');
const prose = element('scene-text');
const chapter = element('chapter');
const chapterBody = element('chapter-body');
const readScene = element<HTMLButtonElement>('read-scene');
const choiceToggle = element<HTMLButtonElement>('choice-toggle');
const stageQuote = element('stage-quote');
const scroll = element('chapter-scroll');
const readMore = element<HTMLButtonElement>('read-more');
const choices = element('choices');
const save = element('save-status');
const back = element<HTMLButtonElement>('back');
const interaction = element('interaction');
const objective = element('objective');
const actions = element('actions');
const stageState = element('stage-state');
const settings = element<HTMLDialogElement>('settings');
const journal = element<HTMLDialogElement>('journal');
const journalCount = element('journal-count');
const view = element<HTMLButtonElement>('view-toggle');
const settingsView = element<HTMLButtonElement>('settings-view');
const fullscreenSetting = element('fullscreen-setting');
const fullscreenNotice = element('fullscreen-notice');
const fullscreenToggle = element<HTMLButtonElement>('fullscreen-toggle');
const soundToggle = element<HTMLButtonElement>('sound-toggle');
const qualityToggle = element<HTMLButtonElement>('quality-toggle');
const audio = new GameAudio();
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

const browserStorage = {
  getItem: (key: string) => localStorage.getItem(key),
  setItem: (key: string, value: string) => localStorage.setItem(key, value),
  removeItem: (key: string) => localStorage.removeItem(key),
};
const preferencesKey = 'abdullaah-turn-based-game.preferences';
interface Preferences { reading: boolean; sound: boolean; low: boolean }

function readPreferences(): Preferences {
  try {
    const value = JSON.parse(browserStorage.getItem(preferencesKey) ?? '{}') as Partial<Preferences> | null;
    return { reading: value?.reading === true, sound: value?.sound === true, low: value?.low === true };
  } catch { return { reading: false, sound: false, low: false }; }
}

const preview = getScene(Number(new URLSearchParams(location.search).get('scene')));
const preferences = readPreferences();
let progress = preview ? startProgress(preview.id) : loadProgress(browserStorage);
let world: World | undefined;
let creatingWorld: Promise<void> | undefined;
let worldAvailable = true;
let worldStatus: WorldStatus = { mode: 'quiet', label: '' };
let actionMode = '';
let duelWon = false;
let resumedEnding = false;
let stagedChoice = '';
let traveling = false;
let storyExpanded = false;
let continueInPlace = false;

function storePreferences(): void {
  try { browserStorage.setItem(preferencesKey, JSON.stringify(preferences)); }
  catch { /* Settings remain available for the current session. */ }
}

function reading(): boolean { return preferences.reading || !worldAvailable; }
function paused(): boolean { return journal.open || settings.open; }

function updateFullscreenSetting(): void {
  fullscreenSetting.hidden = !document.fullscreenEnabled;
  fullscreenToggle.textContent = document.fullscreenElement ? 'Exit fullscreen' : 'Enter fullscreen';
}

function updateSettings(): void {
  const label = reading() ? '3D adventure' : 'Story mode';
  view.textContent = label;
  settingsView.textContent = worldAvailable ? label : '3D unavailable';
  settingsView.disabled = !worldAvailable;
  updateFullscreenSetting();
  soundToggle.textContent = preferences.sound ? 'On' : 'Off';
  soundToggle.setAttribute('aria-pressed', String(preferences.sound));
  qualityToggle.textContent = preferences.low ? 'Low' : 'Standard';
  qualityToggle.disabled = !worldAvailable;
  element('quality-hint').textContent = preferences.low ? 'Reduced resolution for slower devices.' : 'Uses your display’s pixel density up to 1.5×.';
}

function updateSave(): void {
  if (preview) { save.textContent = 'Scene preview'; return; }
  const saved = saveProgress(browserStorage, progress);
  save.classList.toggle('save-warning', !saved);
  save.textContent = saved ? 'Saved on this device' : 'Browser storage unavailable';
}

function finishTravel(): void {
  const resumeFocus = traveling && !paused();
  traveling = false;
  game.classList.remove('traveling');
  if (resumeFocus) title.focus({ preventScroll: true });
}

function commitProgress(next: Progress): void {
  continueInPlace = Boolean(world) && !reading() && next.path.length === progress.path.length + 1;
  progress = next;
  updateSave();
  renderScene(true);
  if (reading() || !world) finishTravel();
}

function go(next: Progress): void {
  if (next === progress || traveling) return;
  if (!world || reading() || reduceMotion.matches) {
    commitProgress(next);
    return;
  }
  traveling = true;
  window.__ready = false;
  game.classList.add('traveling');
  world.clearInput();
  window.setTimeout(() => commitProgress(next), 220);
}

function blocked(): boolean {
  return !reading() && requiresDuel(stages[sceneOf(progress).id]) && !duelWon;
}

function endingVisible(): boolean {
  const scene = sceneOf(progress);
  if (!scene.ending || reading()) return scene.ending;
  const stage = stages[scene.id];
  if (stage.endingAfterInteraction) return worldStatus.mode === 'interacted';
  return stage.encounter?.kind !== 'duel' || duelWon;
}

function updateSceneIndex(): void {
  const { id, title: storyTitle } = sceneOf(progress);
  const ending = endingVisible();
  sceneIndex.textContent = ending ? `The End · Scene ${id}` : `Scene ${String(id).padStart(2, '0')}`;
  title.textContent = !reading() && !ending ? stages[id].adventureTitle ?? storyTitle : storyTitle;
  if (ending) {
    const discovered = discoverEnding(progress);
    if (discovered !== progress) {
      progress = discovered;
      updateSave();
    }
  }
  journalCount.textContent = String(progress.endings.length);
}

function choiceLocked(index: number): boolean {
  return !reading() && worldStatus.mode === 'exits' && (worldStatus.busy || worldStatus.lockedChoice === index);
}

function setStagedChoice(label: string): void {
  stagedChoice = label;
  game.classList.toggle('performing', Boolean(label));
}

function animateChoice(next: Progress | undefined, label: string, animation: Promise<boolean>): void {
  const current = progress;
  setStagedChoice(label);
  renderChoices();
  renderInteraction();
  const finish = (completed: boolean) => {
    if (progress !== current || traveling) return;
    if (next && (completed || reading())) go(next);
    else {
      setStagedChoice('');
      renderChoices();
      renderInteraction();
    }
  };
  void animation.then(finish);
}

function select(index: number): void {
  if (blocked() || choiceLocked(index) || stagedChoice || paused() || traveling || (!reading() && !world)) return;
  const scene = sceneOf(progress);
  if (scene.id === 2 && world?.hasCellKey && !reading()) {
    if (index === 0) world.interact();
    return;
  }
  if (!reading() && worldStatus.mode === 'exits') {
    const exit = worldStatus.exits.find(({ choice }) => choice === index);
    if (exit) world?.interact(exit);
    return;
  }
  const next = choose(progress, index, { deferEnding: true });
  if (next === progress) return;
  if (scene.id === 9 && world && !reading()) {
    const word = scene.choices[index].target === 19 ? 'fire' : 'ripples';
    animateChoice(next, 'Casting…', world.cast(word));
    return;
  }
  if (scene.id === 2 && index === 0 && world && !reading()) {
    animateChoice(undefined, 'Picking up the keys…', world.takeKeys());
    return;
  }
  if (scene.id === 10 && index === 0 && world && !reading()) {
    animateChoice(next, 'Pushing open the door…', world.pushCastleDoor());
    return;
  }
  if (scene.id === 11 && index === 0 && world && !reading()) {
    animateChoice(next, 'Pulling the lever…', world.pullLever());
    return;
  }
  if (scene.id === 12 && index === 0 && world && !reading()) {
    animateChoice(next, 'Opening the journal…', world.readJournal());
    return;
  }
  if (scene.id === 16 && index === 0 && world && !reading()) {
    animateChoice(next, 'Following Imral…', world.followImralToTemple());
    return;
  }
  if (scene.id === 21 && index === 0 && world && !reading()) {
    animateChoice(next, 'Taking the map…', world.takeMap());
    return;
  }
  audio.play('choice');
  go(next);
}

function chooseInWorld(index: number): void {
  const { id } = sceneOf(progress);
  if (worldStatus.mode === 'exits') {
    if (reading() || choiceLocked(index) || stagedChoice || paused() || traveling) return;
    audio.play('choice');
    go(choose(progress, index, { deferEnding: true }));
    return;
  }
  if (id === 2 && world?.hasCellKey) {
    if (!stagedChoice && !paused() && !traveling) animateChoice(undefined, 'Unlocking the door…', world.unlockCellGate());
    return;
  }
  select(index);
}

function renderChoices(): void {
  const scene = sceneOf(progress);
  const labels = !reading() && !storyExpanded ? adventureChoices[scene.id] : undefined;
  const inWorldChoices = !reading() && (Boolean(stages[scene.id].exits) || (scene.id === 2 && world?.hasCellKey));
  const awaitingDuel = blocked();
  const showChoices = !inWorldChoices && (!awaitingDuel || storyExpanded);
  const ending = endingVisible();
  chapter.classList.toggle('compact-choices', Boolean(labels && showChoices));
  chapter.classList.toggle('scene-hud', !reading() && !storyExpanded && !ending && (!showChoices || !scene.choices.length));
  choices.hidden = !showChoices;
  choiceToggle.hidden = !showChoices;
  const buttons = (inWorldChoices ? [] : scene.choices).map(({ text }, index) => {
    const button = choiceButton(labels?.[index] ?? text, () => select(index), index + 1);
    button.disabled = awaitingDuel || Boolean(stagedChoice) || (!reading() && !world);
    return button;
  });
  choices.replaceChildren(...buttons);
  if (scene.choices.length && awaitingDuel && showChoices) {
    const note = document.createElement('p');
    note.className = 'choice-hint';
    note.textContent = 'Win the duel in the 3D world to continue.';
    choices.prepend(note);
  }
  if (ending) {
    if (scene.loopTo !== null) choices.append(choiceButton('Wake in the cell again', () => go(followLoop(progress)), 1));
    if (progress.path.length > 1) choices.append(choiceButton('Retry the last choice', () => go(retry(progress))));
    choices.append(choiceButton('Start a new journey', () => go(restart(progress))));
  }
  back.hidden = ending || progress.path.length === 1;
}

function actionButton(label: string, key: string | null, perform: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'utility';
  button.textContent = label;
  if (key) {
    button.setAttribute('aria-keyshortcuts', key);
    const shortcut = document.createElement('kbd');
    shortcut.className = 'action-shortcut';
    shortcut.textContent = key;
    shortcut.setAttribute('aria-hidden', 'true');
    button.append(shortcut);
  }
  button.addEventListener('click', perform);
  return button;
}

function renderInteraction(): void {
  const status = worldStatus;
  const stage = stages[sceneOf(progress).id];
  if (status.mode === 'away' || status.mode === 'near') {
    const prefix = status.mode === 'away' ? 'Approach the marker to' : 'Use the marker to';
    worldMarker.setAttribute('aria-label', `${prefix} ${status.label.toLowerCase()}`);
  } else if (status.mode === 'exits') {
    const markerLabel = status.mechanism ?? status.inspection;
    if (markerLabel) worldMarker.setAttribute('aria-label', markerLabel);
  }
  interaction.hidden = status.mode === 'quiet' && !stagedChoice && Boolean(world);
  objective.textContent = stagedChoice ? stagedChoice
    : !world ? 'Loading the 3D world…'
    : status.label;
  if (!stagedChoice && (status.mode === 'near' || status.mode === 'lost'
    || (status.mode === 'exits' && status.nearest && status.lockedChoice === undefined))) objective.textContent = '';
  objective.hidden = !objective.textContent;
  interaction.classList.toggle('danger', status.mode === 'duel' && status.danger);
  interaction.classList.toggle('parry-time', status.mode === 'duel' && status.parryCue);
  interaction.classList.toggle('cleave-time', status.mode === 'duel' && status.cleaveCue);
  stageState.replaceChildren();
  if ('duel' in status) {
    const health = document.createElement('span');
    health.className = 'hearts';
    const lost = 3 - status.duel.health;
    health.textContent = '♥'.repeat(status.duel.health) + '♡'.repeat(lost);
    health.setAttribute('aria-label', `${status.duel.health} of 3 hearts`);
    const enemy = document.createElement('span');
    enemy.className = 'enemy-health';
    enemy.textContent = `Opponent: ${status.duel.enemyHealth}`;
    stageState.append(health, enemy);
  }
  if (stage.fatal) stageState.textContent = '';
  const approach = stage.encounter?.kind === 'interact' ? stage.encounter.approachLabel : undefined;
  const walkLabel = world?.hasCellKey ? 'Walk to the gate' : approach ?? 'Walk to the marker';
  const mode = stagedChoice ? 'staged' : status.mode === 'exits'
    ? `exits:${status.nearest?.choice}:${status.lockedChoice}:${status.mechanism}:${status.inspection}:${status.busy}`
    : `${status.mode}:${status.mode === 'away' ? walkLabel : status.mode === 'near' ? status.label : ''}`;
  if (mode === actionMode) return;
  actionMode = mode;
  actions.replaceChildren();
  if (stagedChoice) return;
  if (status.mode === 'away') {
    actions.append(actionButton(walkLabel, 'E', () => world?.interact()));
  } else if (status.mode === 'near' || status.mode === 'lost') {
    actions.append(actionButton(status.mode === 'lost' ? 'Retry duel' : status.label, 'E', () => world?.interact()));
  } else if (status.mode === 'exits') {
    if (status.busy) return;
    if (status.mechanism) actions.append(actionButton(status.mechanism, status.nearest ? null : 'E', () => world?.useCounterweight()));
    if (world?.canMeltFrostSeal && progress.memories.includes(9)) {
      actions.append(actionButton('Combustion on the seal', null, () => {
        if (!stagedChoice && world?.canMeltFrostSeal) animateChoice(undefined, 'Melting the frost seal…', world.meltFrostSeal());
      }));
    }
    if (status.inspection) actions.append(actionButton(status.inspection, status.nearest ? null : 'E', () => world?.interact('encounter')));
    for (const exit of status.exits) {
      if (exit.choice === status.lockedChoice) continue;
      const nearby = status.nearest === exit;
      const label = nearby ? `Take ${exit.label.toLowerCase()}` : `Walk to ${exit.label.toLowerCase()}`;
      actions.append(actionButton(label, nearby ? 'E' : null, () => world?.interact(exit)));
    }
  }
  if (sceneOf(progress).id === 2 && world && !world.hasCellKey && progress.memories.includes(9)
    && (status.mode === 'away' || status.mode === 'near' || status.mode === 'interacted')) {
    actions.append(actionButton('Ripples!', null, () => {
      if (stagedChoice || !world) return;
      audio.play('ripples');
      animateChoice(undefined, 'Casting…', world.pullKeys());
    }));
  }
  if (status.mode === 'duel') {
    actions.append(
      actionButton('Strike', 'J', () => world?.duelAction('strike')),
      actionButton('Parry', 'K', () => world?.duelAction('parry')),
      actionButton('Dodge', 'L', () => world?.duelAction('dodge')),
    );
  }
}

function acceptWorldStatus(status: WorldStatus): void {
  const wasEnding = endingVisible();
  const newVictory = status.mode === 'won' && !duelWon;
  worldStatus = status;
  if (newVictory) duelWon = true;
  if (newVictory || wasEnding !== endingVisible()) {
    updateSceneIndex();
    renderChoices();
  }
  renderInteraction();
}

function worldFailed(): void {
  worldAvailable = false;
  world?.dispose();
  world = undefined;
  finishTravel();
  applyView();
  window.__ready = true;
  save.textContent = 'Story mode · 3D unavailable on this device';
}

function showWorldMarker(position?: MarkerPosition): void {
  worldMarker.hidden = !position;
  worldMarker.classList.toggle('edge-marker', position?.heading !== undefined);
  if (position) {
    worldMarker.style.left = `${position.x}%`;
    worldMarker.style.top = `${position.y}%`;
    if (position.heading !== undefined) worldMarker.style.setProperty('--marker-heading', `${position.heading}rad`);
  }
}

function enterWorld(): void {
  if (!world || reading()) return;
  const id = sceneOf(progress).id;
  const path = progress.path;
  const keepPosition = continueInPlace;
  continueInPlace = false;
  window.__ready = false;
  void world.enter(id, stages[id], keepPosition, resumedEnding).then(() => {
    const reveal = () => {
      if (path !== progress.path) return;
      finishTravel();
      window.__ready = true;
    };
    if (traveling) requestAnimationFrame(reveal);
    else reveal();
  }).catch(() => { if (path === progress.path) worldFailed(); });
}

function renderProse(): void {
  const scene = sceneOf(progress);
  const endingQuote = !reading() && stages[scene.id].fatal && scene.id !== 40
    ? scene.blocks.find((block) => block.attribution)
    : undefined;
  prose.replaceChildren(...scene.blocks.filter((block) => block !== endingQuote).map(renderBlock));
  stageQuote.hidden = endingQuote === undefined;
  stageQuote.replaceChildren(...(endingQuote ? [renderBlock(endingQuote)] : []));
}

function updateStoryPanel(): void {
  chapterBody.hidden = !reading() && !storyExpanded;
  readScene.hidden = reading();
  readScene.textContent = storyExpanded ? 'Hide story' : 'Read story';
  readScene.setAttribute('aria-expanded', String(storyExpanded));
}

function showChoiceMenu(expanded: boolean): void {
  chapter.classList.toggle('choices-open', expanded);
  choiceToggle.textContent = expanded ? 'Hide choices' : 'Choices';
  choiceToggle.setAttribute('aria-expanded', String(expanded));
}

function applyView(): void {
  const showWorld = !reading();
  game.classList.toggle('reading', !showWorld);
  document.body.classList.toggle('story-mode', !showWorld);
  renderProse();
  updateStoryPanel();
  updateSceneIndex();
  updateSettings();
  renderChoices();
  if (!showWorld) {
    world?.setVisible(false);
    audio.setAmbienceActive(false);
    window.__ready = true;
    return;
  }
  if (world) {
    world.setVisible(true);
    audio.setAmbienceActive(!document.hidden);
    world.setPaused(paused());
    const id = sceneOf(progress).id;
    if (displayedStage !== id) { displayedStage = id; enterWorld(); }
    return;
  }
  if (creatingWorld) return;
  window.__ready = false;
  renderInteraction();
  creatingWorld = import('./world').then(({ World }) => World.create(viewport, {
    status: acceptWorldStatus, choice: chooseInWorld, sound: (event) => audio.play(event),
    leaveCell: () => { if (sceneOf(progress).id === 2) go(choose(progress, 0)); },
    ambient: (outdoors, fire) => audio.ambience(outdoors, fire), unavailable: worldFailed,
    marker: showWorldMarker,
  })).then((created) => {
    world = created;
    world.setQuality(preferences.low);
    applyView();
  }).catch(worldFailed).finally(() => { creatingWorld = undefined; });
}

let displayedStage = 0;
function renderScene(focus: boolean): void {
  const scene = sceneOf(progress);
  const stage = stages[scene.id];
  resumedEnding = !focus && !preview && progress.endings.includes(scene.id);
  duelWon = resumedEnding && stage.encounter?.kind === 'duel';
  showChoiceMenu(false);
  setStagedChoice('');
  worldStatus = { mode: 'quiet', label: '' };
  showWorldMarker();
  displayedStage = 0;
  world?.clearInput();
  game.classList.toggle('fatal', Boolean(stage.fatal));
  game.dataset.scene = String(scene.id);
  element('location').textContent = stage.location ?? loadLevel(stage.level).name;
  applyView();
  scroll.scrollTop = 0;
  if (focus && !traveling) title.focus({ preventScroll: true });
}

function openJournal(): void {
  const content = element('journal-content');
  const label = document.createElement('p');
  label.textContent = `${progress.endings.length} of ${totalEndings} endings discovered`;
  content.replaceChildren(label);
  if (progress.endings.length > 0) {
    const entries = document.createElement('ul');
    for (const id of progress.endings) {
      const entry = document.createElement('li');
      entry.textContent = getScene(id)!.title;
      entries.append(entry);
    }
    content.append(entries);
  }
  if (progress.loops) {
    const loops = document.createElement('p');
    loops.textContent = `Returns to the cell through the loop: ${progress.loops}`;
    content.append(loops);
  }
  if (progress.memories.length) {
    const heading = document.createElement('h3');
    heading.textContent = 'Memory fragments';
    const memories = document.createElement('ul');
    for (const id of progress.memories) {
      const entry = document.createElement('li');
      entry.textContent = memoryNotes[id];
      memories.append(entry);
    }
    content.append(heading, memories);
  }
  journal.showModal();
  world?.setPaused(true);
}

function toggleView(): void {
  if (traveling) return;
  preferences.reading = !preferences.reading;
  storePreferences();
  if (!reading() && settings.open) settings.close();
  applyView();
}

back.addEventListener('click', () => go(retry(progress)));
readScene.addEventListener('click', () => {
  storyExpanded = !storyExpanded;
  if (storyExpanded) showChoiceMenu(false);
  updateStoryPanel();
  renderChoices();
});
choiceToggle.addEventListener('click', () => showChoiceMenu(!chapter.classList.contains('choices-open')));
worldMarker.addEventListener('click', () => {
  if (worldStatus.mode === 'exits' && worldStatus.mechanism) world?.useCounterweight();
  else world?.interact('encounter');
});
view.addEventListener('click', toggleView);
settingsView.addEventListener('click', toggleView);
document.addEventListener('fullscreenchange', updateFullscreenSetting);
fullscreenToggle.addEventListener('click', async () => {
  fullscreenNotice.hidden = true;
  fullscreenToggle.disabled = true;
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else {
      await document.documentElement.requestFullscreen();
      if (settings.open) settings.close();
    }
  } catch {
    fullscreenNotice.hidden = false;
  } finally {
    fullscreenToggle.disabled = false;
    updateFullscreenSetting();
  }
});
element('journal-open').addEventListener('click', openJournal);
element('settings-open').addEventListener('click', () => { settings.showModal(); world?.setPaused(true); });
element('restart').addEventListener('click', () => { settings.close(); go(restart(progress)); });
soundToggle.addEventListener('click', () => {
  preferences.sound = !preferences.sound;
  storePreferences();
  updateSettings();
  audio.setEnabled(preferences.sound);
  audio.play('interact');
});
qualityToggle.addEventListener('click', () => {
  preferences.low = !preferences.low;
  storePreferences();
  updateSettings();
  world?.setQuality(preferences.low);
});
for (const dialog of [settings, journal]) {
  dialog.querySelector('.close-dialog')?.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => world?.setPaused(paused()));
}

function enableSavedAudio(): void {
  audio.setEnabled(preferences.sound);
  document.removeEventListener('pointerdown', enableSavedAudio);
  document.removeEventListener('keydown', enableSavedAudio);
}
document.addEventListener('pointerdown', enableSavedAudio);
document.addEventListener('keydown', enableSavedAudio);

const keyActions: Record<string, DuelAction> = { KeyJ: 'strike', KeyK: 'parry', KeyL: 'dodge' };
document.addEventListener('keydown', (event) => {
  if (paused() || traveling || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.target === scroll && event.code.startsWith('Arrow')) return;
  if (world?.input(event.code, true)) { event.preventDefault(); return; }
  if (event.repeat) return;
  if (event.code === 'KeyE') world?.interact();
  const attack = keyActions[event.code];
  if (attack) world?.duelAction(attack);
  if (/^[1-3]$/.test(event.key)) {
    const scene = sceneOf(progress);
    if (event.key === '1' && scene.loopTo !== null) go(followLoop(progress));
    else select(Number(event.key) - 1);
  }
});
document.addEventListener('keyup', (event) => world?.input(event.code, false));
window.addEventListener('blur', () => world?.clearInput());
document.addEventListener('visibilitychange', () => {
  if (document.hidden) world?.clearInput();
  audio.setAmbienceActive(Boolean(world) && !reading() && !document.hidden);
});

bindWorldPointer(viewport, element('joystick'), {
  walk: (x, y) => world?.walkAt(x, y),
  steer: (x, z, sprinting) => world?.steer(x, z, sprinting) ?? false,
});

function indicateOverflow(): void {
  const more = scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight > 14;
  if (!more && !readMore.hidden && document.activeElement === readMore) scroll.focus({ preventScroll: true });
  readMore.hidden = !more;
}

const readingSize = new ResizeObserver(indicateOverflow);
readingSize.observe(scroll);
readingSize.observe(prose);
const chapterSize = new ResizeObserver(() => {
  game.style.setProperty('--chapter-height', `${chapter.getBoundingClientRect().height}px`);
});
chapterSize.observe(chapter);
scroll.addEventListener('scroll', indicateOverflow, { passive: true });
readMore.addEventListener('click', () => scroll.scrollBy({ top: scroll.clientHeight * .75 }));

for (const button of document.querySelectorAll<HTMLButtonElement>('[data-move]')) {
  const code = button.dataset.move!;
  button.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    button.setPointerCapture(event.pointerId);
    world?.input(code, true);
  });
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    button.addEventListener(event, () => world?.input(code, false));
  }
  button.addEventListener('keydown', (event) => { if (event.code === 'Space' || event.code === 'Enter') world?.input(code, true); });
  button.addEventListener('keyup', (event) => { if (event.code === 'Space' || event.code === 'Enter') world?.input(code, false); });
  button.addEventListener('blur', () => world?.input(code, false));
}

const credits = element('credits');
credits.innerHTML = '<p>Story and original game by Abdullaah.</p><p>Character and dungeon models by <a href="https://kaylousberg.com/">Kay Lousberg</a> (CC0). Cinzel and Crimson Pro are distributed under the SIL Open Font License. Level layouts, additional props and audio were built for this game.</p>';

updateSave();
renderScene(false);
