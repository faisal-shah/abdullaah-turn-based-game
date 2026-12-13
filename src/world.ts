import * as THREE from 'three';
import { act, advanceDuel, beginDuel, incomingAttack, isFinished, isTelegraphing, parryDuration, strikeRange, type Duel, type DuelAction, type DuelFeedback } from './combat';
import { distance, canOccupy, loadLevel, pathTo, type Level, type Point } from './levels';
import { Actor, loadProps } from './models';
import { LevelArt } from './level-art';
import type { SceneStage, WorldExit } from './scene-stage';
import type { AnimationName } from './animation-names';
import type { Sound } from './audio';

export type WorldStatus =
  | { mode: 'quiet' | 'away' | 'near' | 'interacted' | 'event'; label: string }
  | { mode: 'exits'; label: string; exits: readonly WorldExit[]; nearest?: WorldExit; lockedChoice?: number; mechanism?: string; inspection?: string; busy: boolean }
  | { mode: 'duel' | 'won' | 'lost'; label: string; duel: Duel; danger: boolean; parryCue: boolean; cleaveCue: boolean };

export interface MarkerPosition {
  x: number;
  y: number;
  heading?: number;
}

interface WorldEvents {
  status: (status: WorldStatus) => void;
  choice: (index: number) => void;
  leaveCell: () => void;
  sound: (event: Sound) => void;
  ambient: (outdoors: boolean, fire: number) => void;
  marker: (point?: MarkerPosition) => void;
  unavailable: () => void;
}

const feedback: Record<DuelFeedback, string> = {
  ready: 'Watch for the orange warning. Parry just before the strike.', strike: 'Strike landed.',
  miss: 'Out of range. Move closer.', parry: 'Parry ready.', dodge: 'You dodge back.',
  deflect: 'Parried. Strike now for a heavy hit.', evade: 'You avoided the strike.',
  opening: 'The swing missed. Counter now.', guarded: 'The enemy blocked your strike.',
  hit: 'You took a hit.', finish: 'Duel won.', fall: 'You fell in the duel.',
};

const strikes: AnimationName[] = ['strike', 'thrust', 'sweep'];
const imralScenes = new Set([1, 3, 4, 6, 8, 11, 13, 14, 16, 24, 28, 30, 38]);
const movement = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'ShiftLeft', 'ShiftRight']);
const cameraOffset = new THREE.Vector3(5.6, 7.5, 10.3);
const pickupOffset = new THREE.Vector3(4.55, 3.05, 1.95);
const leverOffset = new THREE.Vector3(5.2, 3.8, -.95);
const right = new THREE.Vector2(cameraOffset.z, -cameraOffset.x).normalize();
const down = new THREE.Vector2(cameraOffset.x, cameraOffset.z).normalize();
const encounterRange = 2.75;
const exitRange = 1.45;
const thresholdRange = .28;
const pickupRange = .96;
const mapRange = .75;
const gateRange = .62;
const counterweightRange = 1.4;

interface KeyPickup {
  resolve: (completed: boolean) => void;
  phase: 'approach' | 'take' | 'spell' | 'unlock';
  started: number;
  latchHeard?: boolean;
}

interface PropAction {
  kind: 'lever' | 'journal' | 'door' | 'seal';
  point: Point;
  range: number;
  resolve: (completed: boolean) => void;
  started?: number;
  sounded?: boolean;
  crossing?: boolean;
  bolt?: { origin: THREE.Vector3; target: THREE.Vector3 };
}

interface MapPickup {
  point: Point;
  resolve: (completed: boolean) => void;
  started?: number;
  rustled?: boolean;
}

interface PracticeCast {
  word: 'fire' | 'ripples';
  started: number;
  resolve: (completed: boolean) => void;
  flight?: { origin: THREE.Vector3; started: number; duration: number };
  landed?: boolean;
}

interface ImralArrival {
  gate: Point;
  started: number;
  footstep: number;
  latchHeard?: boolean;
}

interface OpponentWalk {
  route: Point[];
  footstep: number;
}

interface TemplePassage {
  threshold: Point;
  resolve: (completed: boolean) => void;
}

interface DodgeStep {
  x: number;
  z: number;
  started: number;
  progress: number;
}

interface CookieOffering {
  started: number;
  landed: boolean;
}

interface RubbleCast {
  started: number;
  sounded: boolean;
  fallen: boolean;
}

interface GuardPursuit extends OpponentWalk {
  nextPath: number;
}

type CounterweightPhase = 'rest' | 'lifting' | 'carried' | 'lowering' | 'seated' | 'open';

export class World {
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(39, 1, .1, 75);
  private readonly renderer: THREE.WebGLRenderer;
  private readonly hemisphere = new THREE.HemisphereLight(0xb3d1d7, 0x726052, 2.1);
  private readonly sunlight = new THREE.DirectionalLight(0xdce5dc, 2.3);
  private readonly keys = new Set<string>();
  private readonly touch = new THREE.Vector2();
  private touchSprinting = false;
  private readonly picker = new THREE.Raycaster();
  private readonly floor = new THREE.Plane(new THREE.Vector3(0, 1, 0));
  private route: Point[] = [];
  private approach?: { point: Point; range: number };
  private readonly target = new THREE.Vector3();
  private readonly nextTarget = new THREE.Vector3();
  private readonly closeCamera = new THREE.Vector3();
  private readonly keyHand = new THREE.Vector3();
  private readonly floatingWeight = new THREE.Vector3();
  private readonly weightPlacement = new THREE.Vector3();
  private readonly screenPoint = new THREE.Vector3();
  private readonly reduced = matchMedia('(prefers-reduced-motion: reduce)');
  private readonly resize: ResizeObserver;
  private level?: Level;
  private art?: LevelArt;
  private stage?: SceneStage;
  private opponent?: Actor;
  private companion?: Actor;
  private opponentWalk?: OpponentWalk;
  private guardPursuit?: GuardPursuit;
  private templePassage?: TemplePassage;
  private guildFarewell?: number;
  private arenaVerdict?: { started: number; announced: boolean };
  private cookieOffering?: CookieOffering;
  private rubbleCast?: RubbleCast;
  private duel?: Duel;
  private dodgeStep?: DodgeStep;
  private duelVictoryAt = 0;
  private interacted = false;
  private stageId = 0;
  private change = 0;
  private time = 0;
  private lastStamp = 0;
  private paused = false;
  private shown = true;
  private low = false;
  private lastStatus = '';
  private lastWarning = false;
  private animatedAttack = -Infinity;
  private nextFootstep = 0;
  private nextAmbientCheck = 0;
  private pickup?: KeyPickup;
  private propAction?: PropAction;
  private mapPickup?: MapPickup;
  private practiceCast?: PracticeCast;
  private arrival?: ImralArrival;
  private keyInHand = false;
  private gateUnlocked = false;
  private leftCell = false;
  private passedThroughExit = false;
  private counterweightPhase: CounterweightPhase = 'rest';
  private counterweightStarted = 0;
  private counterweightAngle = 0;
  private closeup = 0;
  private wakeAt = 0;
  private wakingUntil = 0;

  private get counterweightMoving(): boolean {
    return this.counterweightPhase === 'lifting' || this.counterweightPhase === 'lowering' || this.counterweightPhase === 'seated';
  }
  private get performing(): boolean {
    return Boolean(this.pickup || this.propAction || this.mapPickup || this.practiceCast || this.counterweightMoving
      || this.templePassage || this.arenaVerdict || this.cookieOffering || this.rubbleCast || this.guildFarewell !== undefined || this.duelVictoryAt > this.time);
  }
  get hasCellKey(): boolean { return this.stageId === 2 && this.keyInHand; }
  get canMeltFrostSeal(): boolean {
    return Boolean(this.stage?.counterweight) && this.counterweightPhase === 'rest';
  }

  isLockedChoice(sceneId: number, choice: number): boolean {
    return sceneId === this.stageId && this.stage?.counterweight?.unlockChoice === choice && this.counterweightPhase !== 'open';
  }

  private constructor(private readonly host: HTMLElement, private readonly player: Actor, private readonly events: WorldEvents, context: WebGL2RenderingContext) {
    this.renderer = new THREE.WebGLRenderer({ canvas: context.canvas as HTMLCanvasElement, context });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.13;
    this.renderer.domElement.setAttribute('aria-hidden', 'true');
    this.renderer.domElement.addEventListener('webglcontextlost', this.contextLost);
    this.sunlight.position.set(4, 10, 7);
    this.scene.add(this.hemisphere, this.sunlight, player.object);
    host.replaceChildren(this.renderer.domElement);
    this.resize = new ResizeObserver(() => this.setSize());
    this.resize.observe(host);
    this.setSize();
    this.renderer.setAnimationLoop(this.frame);
  }

  static async create(host: HTMLElement, events: WorldEvents): Promise<World> {
    const context = document.createElement('canvas').getContext('webgl2', { antialias: true, powerPreference: 'low-power' });
    if (!context) throw new Error('WebGL2 unavailable');
    const [, player] = await Promise.all([loadProps(), Actor.create('player')]);
    return new World(host, player, events, context);
  }

  private contextLost = (event: Event): void => {
    event.preventDefault();
    this.events.unavailable();
  };

  async enter(sceneId: number, stage: SceneStage, keepPosition: boolean, completedEnding: boolean): Promise<void> {
    const change = ++this.change;
    this.finishPickup(false);
    this.finishPropAction(false);
    this.finishMapPickup(false);
    this.finishCast(false);
    this.finishTemplePassage(false);
    const continueInPlace = keepPosition && this.stage?.level === stage.level;
    this.stage = stage;
    this.stageId = sceneId;
    this.interacted = completedEnding && Boolean(stage.endingAfterInteraction || stage.encounter?.kind === 'duel');
    this.arrival = undefined;
    this.opponentWalk = undefined;
    this.guardPursuit = undefined;
    this.guildFarewell = undefined;
    this.arenaVerdict = undefined;
    this.cookieOffering = undefined;
    this.rubbleCast = undefined;
    this.keyInHand = false;
    this.gateUnlocked = this.leftCell = false;
    this.passedThroughExit = false;
    this.counterweightPhase = 'rest';
    this.closeup = 0;
    this.wakeAt = this.wakingUntil = 0;
    this.route = [];
    this.approach = undefined;
    this.lastWarning = false;
    this.animatedAttack = -Infinity;
    this.nextAmbientCheck = this.time;
    this.duel = undefined;
    this.dodgeStep = undefined;
    this.duelVictoryAt = 0;
    this.lastStatus = '';
    this.art?.dispose();
    this.opponent?.dispose();
    this.opponent = undefined;
    this.companion?.dispose();
    this.companion = undefined;
    this.level = loadLevel(stage.level);
    this.art = new LevelArt(this.level, stage, sceneId);
    if (sceneId === 47 && completedEnding) this.art.animateRubble(2.52, true);
    this.scene.add(this.art.object);
    this.scene.background = this.art.background;
    this.scene.fog = new THREE.FogExp2(this.art.background, this.art.outdoors ? .023 : .046);
    this.camera.fov = this.art.outdoors ? 46 : 39;
    this.camera.updateProjectionMatrix();
    this.hemisphere.color.copy(this.art.light);
    this.player.reset();
    this.player.showBlades([7, 8, 15, 16, 17, 24, 29, 30, 39, 41, 42, 44, 45, 46].includes(sceneId));
    const { spawn, focus } = this.level;
    if (!continueInPlace) {
      this.player.object.position.set(spawn.x, 0, spawn.z);
      this.player.object.rotation.y = Math.atan2(focus.x - spawn.x, focus.z - spawn.z);
    }
    if (sceneId === 22 && completedEnding) this.player.object.position.set(0, 0, .92);
    if (stage.fatal) this.player.animate('fall', true);
    if (sceneId === 1 && !this.reduced.matches) {
      this.player.animate('rest', true);
      this.player.update(.12);
      this.wakeAt = this.time + .47;
    }
    this.followCamera(1);
    this.publish();
    if (!stage.character) return;
    const opponent = await Actor.create(stage.character, stage.character === 'mage' && imralScenes.has(sceneId));
    if (change !== this.change) { opponent.dispose(); return; }
    opponent.object.position.set(focus.x, 0, focus.z);
    opponent.object.rotation.y = Math.atan2(spawn.x - focus.x, spawn.z - focus.z);
    if (sceneId === 22) opponent.object.position.set(1.2, 0, -1.12);
    const arrivalGate = sceneId === 1 && !this.reduced.matches ? this.art.cellExit : undefined;
    if (arrivalGate) {
      opponent.object.position.set(arrivalGate.x, 0, arrivalGate.z - .58);
      this.arrival = { gate: arrivalGate, started: this.time, footstep: this.time + .69 };
    }
    if (stage.character === 'skeleton' && [12, 21, 25].includes(sceneId)) opponent.poseFallen();
    if (sceneId === 31 || sceneId === 40) opponent.style('ghost');
    if (sceneId === 36) opponent.style('demon');
    if ([42, 46, 47].includes(sceneId)) opponent.style('warden');
    if (completedEnding && (stage.encounter?.kind === 'duel' || sceneId === 47)) opponent.poseFallen();
    if (sceneId === 31 && completedEnding) opponent.object.visible = false;
    if (sceneId === 48) opponent.dressTraveler();
    this.opponent = opponent;
    this.scene.add(opponent.object);
    if (sceneId === 19) {
      const instructor = await Actor.create('mage');
      if (change !== this.change) { instructor.dispose(); return; }
      instructor.object.position.set(focus.x, 0, focus.z);
      instructor.object.rotation.y = opponent.object.rotation.y;
      this.companion = instructor;
      this.scene.add(instructor.object);
      const post = { x: 3.2, z: -2.1 };
      const door = this.level.tiles.find((tile) => tile.piece === 'a' && tile.x > 0);
      const route = door && pathTo(this.level, door, post);
      if (door && route && !this.reduced.matches) {
        opponent.object.position.set(door.x + .44, 0, door.z);
        this.opponentWalk = { route: [door, ...route, post], footstep: this.time + .22 };
        this.events.sound('school-alarm');
      } else {
        opponent.object.position.set(post.x, 0, post.z);
      }
    } else if (sceneId === 43) {
      const twin = await Actor.create('hooded');
      if (change !== this.change) { twin.dispose(); return; }
      for (const [index, spirit] of [opponent, twin].entries()) {
        const side = index === 0 ? -1 : 1;
        spirit.style('ghost');
        spirit.showBlades(false);
        spirit.setHeightScale(.76);
        const position = spirit.object.position.set(focus.x + side * 1.64, .06, focus.z - .23);
        spirit.object.rotation.y = Math.atan2(focus.x - position.x, focus.z - position.z);
        spirit.fadeSpirit(completedEnding ? 1 : 0);
      }
      this.companion = twin;
      this.scene.add(twin.object);
    } else if (sceneId === 29) {
      const mentor = await Actor.create('mage', true);
      if (change !== this.change) { mentor.dispose(); return; }
      const position = mentor.object.position.set(spawn.x - 1.72, 0, spawn.z + .38);
      mentor.object.rotation.y = Math.atan2(focus.x - position.x, focus.z - position.z);
      this.companion = mentor;
      this.scene.add(mentor.object);
    } else if (sceneId === 37) {
      opponent.showBlades(false);
      const child = await Actor.create('player');
      if (change !== this.change) { child.dispose(); return; }
      child.showBlades(false);
      child.setHeightScale(.62);
      child.object.position.set(focus.x + .98, 0, focus.z + .34);
      child.object.rotation.y = opponent.object.rotation.y;
      this.companion = child;
      this.scene.add(child.object);
    }
    this.publish();
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) this.clearInput();
  }

  setVisible(visible: boolean): void {
    this.shown = visible;
    if (!visible) {
      this.finishPickup(true);
      this.finishPropAction(true);
      this.finishMapPickup(true);
      this.finishCast(true);
      this.finishTemplePassage(true);
      this.clearInput();
    }
  }

  setQuality(low: boolean): void {
    this.low = low;
    this.setSize();
  }

  private setSize(): void {
    const width = this.host.clientWidth;
    const height = this.host.clientHeight;
    if (!width || !height) return;
    this.renderer.setPixelRatio(this.low ? .85 : Math.min(devicePixelRatio, 1.5));
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  input(code: string, pressed: boolean): boolean {
    if (!movement.has(code)) return false;
    if (pressed && (this.paused || !this.shown)) return false;
    if (pressed && this.performing) return true;
    if (pressed) { this.keys.add(code); if (!code.startsWith('Shift')) this.stopWalking(); }
    else this.keys.delete(code);
    return true;
  }

  private stopWalking(): void { this.route = []; this.approach = undefined; }

  clearInput(): void {
    this.keys.clear();
    if (!this.performing) this.stopWalking();
    this.touch.set(0, 0);
    this.touchSprinting = false;
  }

  steer(x: number, z: number, sprinting: boolean): boolean {
    if (this.paused || !this.shown || this.performing || this.stage?.fatal || this.duel?.health === 0) return false;
    this.touch.set(x, z);
    this.touchSprinting = sprinting && this.counterweightPhase !== 'carried';
    if (x || z) this.stopWalking();
    return this.touchSprinting;
  }

  walkAt(clientX: number, clientY: number): void {
    if (!this.level || this.paused || !this.shown || this.performing || this.stage?.fatal || this.duel?.health === 0) return;
    const frame = this.host.getBoundingClientRect();
    const x = (clientX - frame.left) / frame.width * 2 - 1;
    const y = 1 - (clientY - frame.top) / frame.height * 2;
    this.camera.updateMatrixWorld();
    this.picker.setFromCamera(new THREE.Vector2(x, y), this.camera);
    const destination = this.picker.ray.intersectPlane(this.floor, new THREE.Vector3());
    if (!destination || Math.abs(destination.x) > this.level.width / 2 || Math.abs(destination.z) > this.level.depth / 2) return;
    const mechanism = this.counterweightTarget();
    if (mechanism && distance(mechanism, destination) < .82) { this.useCounterweight(); return; }
    const exit = this.stage?.exits?.find(({ point, threshold }) =>
      distance(point, destination) < .8 || distance(threshold, destination) < .8);
    if (exit) { this.interact(exit); return; }
    const marker = this.encounterPoint();
    if (marker && this.stage?.encounter && this.stage.encounter.kind !== 'spell' && !this.duel
      && (!this.interacted || this.hasCellKey) && distance(marker, destination) < .8) {
      this.interact('encounter');
      return;
    }
    const route = pathTo(this.level, this.player.object.position, destination);
    if (!route) return;
    if (canOccupy(this.level, destination)) route.push(destination);
    this.route = route;
    this.approach = undefined;
  }

  private encounterPoint(): Point | undefined {
    const mechanism = this.counterweightTarget();
    if (mechanism) return mechanism;
    const gate = this.cellGateTarget();
    if (gate) return gate;
    if (this.stageId === 21 || this.stageId === 35) return this.art?.mapPosition;
    const encounter = this.stage?.encounter;
    if (encounter && 'point' in encounter && encounter.point) return encounter.point;
    return this.opponent?.object.position ?? this.level?.focus;
  }

  private cellGateTarget(): Point | undefined {
    const gate = this.art?.cellExit;
    if (!this.hasCellKey || !gate) return undefined;
    return { x: gate.x, z: gate.z + (this.gateUnlocked ? .24 : 1.02) };
  }

  private encounterDistance(): number {
    const point = this.encounterPoint();
    return point ? distance(this.player.object.position, point) : Infinity;
  }

  private get interactionRange(): number {
    const encounter = this.stage?.encounter;
    return encounter?.kind === 'interact' ? encounter.range ?? encounterRange : encounterRange;
  }

  private closestExit(): WorldExit | undefined {
    const position = this.player.object.position;
    let closest: WorldExit | undefined;
    for (const exit of this.stage?.exits ?? []) {
      if (this.isLockedChoice(this.stageId, exit.choice)) continue;
      if (!closest || distance(position, exit.point) < distance(position, closest.point)) closest = exit;
    }
    return closest;
  }

  private walkToMarker(point: Point, range: number): boolean {
    if (!this.level) return false;
    const route = pathTo(this.level, this.player.object.position, point);
    if (!route) return false;
    if (canOccupy(this.level, point)) route.push(point);
    this.route = route;
    this.approach = { point, range };
    return true;
  }

  interact(target?: WorldExit | 'encounter'): void {
    if (this.paused || !this.shown || this.performing || this.leftCell || this.passedThroughExit) return;
    const gate = this.art?.cellExit;
    const gateTarget = this.cellGateTarget();
    if (gate && gateTarget) {
      if (this.gateUnlocked) this.walkToMarker({ x: gate.x, z: gate.z - .42 }, .33);
      else if (this.encounterDistance() > gateRange) this.walkToMarker(gateTarget, .48);
      else this.events.choice(0);
      return;
    }
    const exit = target === 'encounter' ? undefined : target ?? this.closestExit();
    const nearExit = exit !== undefined && distance(this.player.object.position, exit.point) <= exitRange;
    if (!target && this.counterweightTarget() && !nearExit) {
      this.useCounterweight();
      return;
    }
    const visitEncounter = !this.interacted && this.stage?.encounter?.kind === 'interact';
    if (exit && (target || nearExit || !visitEncounter) && this.stage?.exits?.includes(exit)) {
      if (this.isLockedChoice(this.stageId, exit.choice)) return;
      this.walkToMarker(nearExit ? exit.threshold : exit.point, nearExit ? thresholdRange + .12 : exitRange);
      return;
    }
    if (this.interacted) return;
    const encounter = this.stage?.encounter;
    const point = this.encounterPoint();
    if (!encounter || encounter.kind === 'spell' || !point) return;
    if (encounter.kind === 'duel' && this.duel?.health === 0) {
      this.opponent?.reset();
      this.player.reset();
      this.duel = undefined;
      this.dodgeStep = undefined;
    }
    if (this.duel) return;
    if (this.encounterDistance() > this.interactionRange) {
      this.walkToMarker(point, this.interactionRange);
      return;
    }
    this.stopWalking();
    if (encounter.kind === 'choice') {
      this.events.choice(encounter.choice);
      return;
    }
    if (encounter.kind === 'duel') {
      if (!this.opponent) return;
      const enemyHealth = encounter.health ?? (this.stageId === 7 ? 4 : this.stageId === 44 ? 7 : 5);
      this.duel = beginDuel(this.time, enemyHealth, encounter.attacks, encounter.warded);
      this.animatedAttack = -Infinity;
    } else {
      if (encounter.kind === 'interact' && !encounter.point && this.opponent) {
        const figure = this.opponent.object;
        const player = this.player.object.position;
        figure.rotation.y = Math.atan2(player.x - figure.position.x, player.z - figure.position.z);
        this.opponent.animate('interact', true);
      }
      const player = this.player.object;
      player.rotation.y = Math.atan2(point.x - player.position.x, point.z - player.position.z);
      if (this.stageId === 22) {
        this.clearInput();
        player.rotation.y = Math.atan2(-player.position.x, -2.8 - player.position.z);
        this.arenaVerdict = { started: this.time, announced: false };
        this.publish();
        return;
      }
      if (this.stageId === 43) {
        if (!this.opponent || !this.companion) return;
        this.clearInput();
        this.cookieOffering = { started: this.time, landed: false };
        this.player.animate('pickup', true);
        this.publish();
        return;
      }
      if (this.stageId === 47) {
        if (!this.opponent) return;
        this.clearInput();
        this.rubbleCast = { started: this.time, sounded: false, fallen: false };
        this.player.animate('spell', true);
        this.publish();
        return;
      }
      this.player.animate('interact', true);
      if (this.stageId === 31 && this.opponent) {
        this.guildFarewell = this.time;
        this.art?.spell('souls', point, this.time, 1.65);
        this.events.sound('guild-echo');
        this.publish();
        return;
      }
      this.interacted = true;
    }
    this.events.sound('interact');
    this.publish();
  }

  private counterweightTarget(): Point | undefined {
    const puzzle = this.stage?.counterweight;
    if (this.counterweightPhase === 'rest') return puzzle?.weight;
    if (this.counterweightPhase === 'carried') return puzzle?.plate;
    return undefined;
  }

  useCounterweight(): void {
    const point = this.counterweightTarget();
    if (!point || this.paused || !this.shown || this.performing) return;
    const player = this.player.object;
    if (distance(point, player.position) > counterweightRange) {
      this.walkToMarker(point, counterweightRange);
      return;
    }
    this.clearInput();
    player.rotation.y = Math.atan2(point.x - player.position.x, point.z - player.position.z);
    const lift = this.counterweightPhase === 'rest';
    this.counterweightPhase = lift ? 'lifting' : 'lowering';
    this.counterweightStarted = this.time;
    this.weightPlacement.copy(this.floatingWeight);
    this.player.animate(lift ? 'spell' : 'interact', true);
    if (lift) {
      this.art?.spell('ripples', point, this.time, 1.15);
      this.events.sound('ripples');
    }
    this.publish();
  }

  private updateCounterweight(): void {
    const puzzle = this.stage?.counterweight;
    if (!puzzle || !this.art || this.counterweightPhase === 'rest' || this.counterweightPhase === 'open') return;
    const elapsed = this.time - this.counterweightStarted;
    const position = this.floatingWeight;
    if (this.counterweightPhase === 'lifting' || this.counterweightPhase === 'carried') {
      const lift = this.counterweightPhase === 'carried' ? 1 : THREE.MathUtils.smoothstep(elapsed, .12, .8);
      const player = this.player.object.position;
      const hover = this.reduced.matches ? 0 : Math.sin(this.time * 4) * .07;
      position.set(THREE.MathUtils.lerp(puzzle.weight.x, player.x + .74, lift),
        .27 + lift * (1.01 + hover), THREE.MathUtils.lerp(puzzle.weight.z, player.z - .36, lift));
      this.counterweightAngle = this.reduced.matches ? 0 : elapsed * 1.3 * lift;
      this.art.moveCounterweight(position.x, position.y, position.z, this.counterweightAngle, lift);
      if (lift === 1) this.counterweightPhase = 'carried';
      return;
    }
    const drop = THREE.MathUtils.smoothstep(elapsed, .15, .65);
    const start = this.weightPlacement;
    const open = THREE.MathUtils.smoothstep(elapsed, .65, 1.45);
    position.set(THREE.MathUtils.lerp(start.x, puzzle.plate.x, drop),
      THREE.MathUtils.lerp(start.y, .455 - .055 * open, drop), THREE.MathUtils.lerp(start.z, puzzle.plate.z, drop));
    this.art.moveCounterweight(position.x, position.y, position.z, this.counterweightAngle, 1 - drop);
    if (drop < 1) return;
    if (this.counterweightPhase === 'lowering') {
      this.counterweightPhase = 'seated';
      this.events.sound('door');
    }
    this.art.openCounterweightGate(open);
    if (open === 1) this.counterweightPhase = 'open';
  }

  cast(word: 'fire' | 'ripples'): Promise<boolean> {
    if (this.stage?.encounter?.kind !== 'spell' || !this.art || this.performing || !this.shown || this.paused) return Promise.resolve(false);
    this.clearInput();
    const target = this.art.practiceTarget;
    const player = this.player.object;
    player.rotation.y = Math.atan2(target.x - player.position.x, target.z - player.position.z);
    this.player.animate('spell', true);
    return new Promise((resolve) => { this.practiceCast = { word, started: this.time, resolve }; });
  }

  private finishCast(completed: boolean): void {
    const cast = this.practiceCast;
    this.practiceCast = undefined;
    if (!cast) return;
    this.art?.hideSpellBolt();
    cast.resolve(completed);
  }

  private updateCast(): void {
    const cast = this.practiceCast;
    const art = this.art;
    if (!cast || !art || this.time - cast.started < .30) return;
    if (!cast.flight) {
      const origin = this.player.keyHandPosition(new THREE.Vector3());
      const duration = THREE.MathUtils.clamp(distance(origin, art.practiceTarget) / 9.2, .37, 1.05);
      cast.flight = { origin, duration, started: this.time };
      this.events.sound('spell-release');
    }
    const { origin, duration, started } = cast.flight;
    const elapsed = this.time - started;
    if (elapsed < duration) {
      art.moveSpellBolt(cast.word, origin, elapsed / duration);
      return;
    }
    if (!cast.landed) {
      art.hideSpellBolt();
      art.spell(cast.word, art.practiceTarget, this.time);
      this.events.sound(cast.word);
      cast.landed = true;
    }
    if (elapsed > duration + .63) this.finishCast(true);
  }

  pullKeys(): Promise<boolean> {
    if (this.stageId !== 2 || !this.art || !this.level || this.paused || !this.shown || this.performing || this.hasCellKey) return Promise.resolve(false);
    this.clearInput();
    this.player.animate('spell', true);
    this.art.spell('ripples', this.level.focus, this.time);
    this.interacted = true;
    return new Promise((resolve) => { this.pickup = { resolve, phase: 'spell', started: this.time }; });
  }

  takeKeys(): Promise<boolean> {
    if (this.stageId !== 2 || !this.level || this.performing || !this.shown || this.paused || this.hasCellKey) return Promise.resolve(false);
    this.clearInput();
    if (!this.walkToMarker(this.level.focus, pickupRange)) return Promise.resolve(false);
    return new Promise((resolve) => { this.pickup = { resolve, phase: 'approach', started: this.time }; });
  }

  unlockCellGate(): Promise<boolean> {
    const gate = this.art?.cellExit;
    if (!gate || !this.hasCellKey || this.gateUnlocked || this.performing || !this.shown || this.paused
      || this.encounterDistance() > gateRange) return Promise.resolve(false);
    this.clearInput();
    const player = this.player.object;
    player.rotation.y = Math.atan2(gate.x + .48 - player.position.x, gate.z - player.position.z);
    this.player.animate('interact', true);
    return new Promise((resolve) => { this.pickup = { resolve, phase: 'unlock', started: this.time }; });
  }

  private finishPickup(completed: boolean): void {
    const pickup = this.pickup;
    this.pickup = undefined;
    pickup?.resolve(completed);
  }

  private updatePickup(): void {
    if (!this.level || !this.art) return;
    const pickup = this.pickup;
    if (this.keyInHand && pickup?.phase !== 'take') this.art.holdKey(this.player.keyHandPosition(this.keyHand), 1);
    if (!pickup) return;
    const player = this.player.object;
    const key = this.level.focus;
    const elapsed = this.time - pickup.started;
    if (pickup.phase === 'approach') {
      if (distance(player.position, key) > pickupRange) {
        if (!this.route.length) this.finishPickup(false);
        return;
      }
      this.stopWalking();
      this.interacted = true;
      player.rotation.y = Math.atan2(key.x - player.position.x, key.z - player.position.z);
      this.player.animate('pickup', true);
      pickup.phase = 'take';
      pickup.started = this.time;
      return;
    }
    const gate = this.art.cellExit;
    if (pickup.phase === 'take') {
      const duration = this.player.duration('pickup');
      const grasp = duration * .45;
      if (elapsed >= grasp) {
        if (!this.keyInHand) this.events.sound('keys');
        this.keyInHand = true;
        const lift = THREE.MathUtils.smoothstep(elapsed, grasp, grasp + .21);
        this.art.holdKey(this.player.keyHandPosition(this.keyHand), lift);
      }
      if (elapsed > duration + .38) this.finishPickup(true);
      return;
    }
    if (pickup.phase === 'spell') {
      const lift = THREE.MathUtils.smoothstep(elapsed, .04, .48);
      this.player.keyHandPosition(this.keyHand);
      this.keyHand.y += Math.sin(lift * Math.PI) * 1.35;
      this.art.holdKey(this.keyHand, lift);
      if (elapsed >= .62) {
        this.keyInHand = true;
        this.events.sound('keys');
        this.finishPickup(true);
      }
      return;
    }
    if (gate) {
      const contact = THREE.MathUtils.smoothstep(elapsed, .10, .34) * (1 - THREE.MathUtils.smoothstep(elapsed, .36, .62));
      this.keyHand.x = THREE.MathUtils.lerp(this.keyHand.x, gate.x + .57, contact);
      this.keyHand.y = THREE.MathUtils.lerp(this.keyHand.y, 1.08, contact);
      this.keyHand.z = THREE.MathUtils.lerp(this.keyHand.z, gate.z + .36, contact);
      this.art.holdKey(this.keyHand, 1);
      if (elapsed > .35 && !pickup.latchHeard) { this.events.sound('door'); pickup.latchHeard = true; }
      this.art.openCellGate(THREE.MathUtils.smoothstep(elapsed, .36, 1));
      if (elapsed < 1.10) return;
      this.gateUnlocked = true;
    }
    this.finishPickup(Boolean(gate));
  }

  private checkCellExit(): void {
    const gate = this.art?.cellExit;
    if (!gate || !this.gateUnlocked || this.leftCell) return;
    const { x, z } = this.player.object.position;
    if (Math.abs(x - gate.x) > .7 || z >= gate.z - .10) return;
    this.leftCell = true;
    this.clearInput();
    this.events.leaveCell();
  }

  private checkPassages(): void {
    if (this.passedThroughExit || !this.stage?.exits) return;
    const player = this.player.object.position;
    const exit = this.stage.exits.find(({ choice, threshold }) =>
      !this.isLockedChoice(this.stageId, choice) && distance(player, threshold) <= thresholdRange);
    if (!exit) return;
    this.passedThroughExit = true;
    this.clearInput();
    this.events.choice(exit.choice);
  }

  pullLever(): Promise<boolean> {
    return this.startPropAction('lever', 11, 1.05);
  }

  readJournal(): Promise<boolean> {
    return this.startPropAction('journal', 12, .45);
  }

  pushCastleDoor(): Promise<boolean> {
    return this.startPropAction('door', 10, .45);
  }

  meltFrostSeal(): Promise<boolean> {
    const gate = this.stage?.counterweight?.gate;
    if (!gate || !this.canMeltFrostSeal) return Promise.resolve(false);
    return this.startPropAction('seal', 5, .68, { x: gate.x, z: gate.z + 1.42 });
  }

  followImralToTemple(): Promise<boolean> {
    if (this.stageId !== 16 || !this.level || !this.opponent || this.performing || !this.shown || this.paused) return Promise.resolve(false);
    const doorway = this.level.tiles.find(({ piece, row }) => piece === 'a' && row === 0);
    if (!doorway) return Promise.resolve(false);
    const threshold = { x: doorway.x + .34, z: doorway.z - .43 };
    const guideThreshold = { x: doorway.x - .32, z: doorway.z - .45 };
    const guideRoute = pathTo(this.level, this.opponent.object.position, guideThreshold);
    if (!guideRoute || !canOccupy(this.level, threshold) || !canOccupy(this.level, guideThreshold)) return Promise.resolve(false);
    this.clearInput();
    if (!this.walkToMarker(threshold, thresholdRange + .12)) return Promise.resolve(false);
    if (this.duel) {
      this.duel = undefined;
      this.dodgeStep = undefined;
      this.player.reset();
      this.opponent.reset();
    }
    this.opponentWalk = { route: [...guideRoute, guideThreshold], footstep: this.time + .21 };
    return new Promise((resolve) => { this.templePassage = { threshold, resolve }; });
  }

  private finishTemplePassage(completed: boolean): void {
    const passage = this.templePassage;
    if (!passage) return;
    this.templePassage = undefined;
    this.opponentWalk = undefined;
    this.stopWalking();
    this.opponent?.animate('idle');
    passage.resolve(completed);
  }

  private updateTemplePassage(): void {
    if (!this.templePassage) return;
    const arrived = distance(this.player.object.position, this.templePassage.threshold) <= thresholdRange;
    if (arrived && !this.opponentWalk) this.finishTemplePassage(true);
    else if (!arrived && !this.route.length) this.finishTemplePassage(false);
  }

  private startPropAction(kind: PropAction['kind'], scene: number, range: number, point = this.encounterPoint()): Promise<boolean> {
    if (this.stageId !== scene || !point || this.performing || !this.shown || this.paused) return Promise.resolve(false);
    this.clearInput();
    if (!this.walkToMarker(point, range)) return Promise.resolve(false);
    return new Promise((resolve) => { this.propAction = { kind, point, range, resolve }; });
  }

  private finishPropAction(completed: boolean): void {
    const action = this.propAction;
    this.propAction = undefined;
    if (action?.kind === 'seal') {
      const amount = completed ? 1 : 0;
      this.art?.hideSpellBolt();
      this.art?.warmFrostSeal(amount);
      this.art?.openCounterweightGate(amount, false);
      if (completed) this.counterweightPhase = 'open';
    }
    if (!completed && action?.started !== undefined) {
      this.interacted = false;
      if (action.kind === 'door') this.art?.openCastleDoor(0);
    }
    action?.resolve(completed);
  }

  private updatePropAction(): void {
    const action = this.propAction;
    if (!action || !this.art) return;
    if (action.started === undefined) {
      const player = this.player.object;
      if (distance(player.position, action.point) > action.range) {
        if (!this.route.length) this.finishPropAction(false);
        return;
      }
      this.stopWalking();
      if (action.kind !== 'seal') this.interacted = true;
      const facing = action.kind === 'door' ? this.art.castlePassage ?? action.point
        : action.kind === 'seal' ? this.stage?.counterweight?.gate ?? action.point : action.point;
      player.rotation.y = Math.atan2(facing.x - player.position.x, facing.z - player.position.z);
      this.player.animate(action.kind === 'seal' ? 'spell' : 'interact', true);
      action.started = this.time;
    }
    const elapsed = this.time - action.started;
    if (elapsed >= .31 && !action.sounded) {
      if (action.kind === 'seal') {
        this.events.sound('spell-release');
        const gate = this.stage?.counterweight?.gate;
        if (gate) action.bolt = {
          origin: this.player.keyHandPosition(new THREE.Vector3()),
          target: new THREE.Vector3(gate.x, 1.23, gate.z + .18),
        };
      } else this.events.sound(action.kind === 'journal' ? 'paper' : action.kind);
      action.sounded = true;
    }
    if (action.kind === 'lever') {
      this.art.animateTrolley(THREE.MathUtils.smoothstep(elapsed, .24, .65), THREE.MathUtils.smoothstep(elapsed, .56, 1.53));
      if (elapsed > 1.74) this.finishPropAction(true);
    } else if (action.kind === 'journal') {
      this.art.openJournal(THREE.MathUtils.smoothstep(elapsed, .30, .95));
      if (elapsed > 1.41) this.finishPropAction(true);
    } else if (action.kind === 'seal') {
      if (action.bolt && elapsed < .63) {
        this.art.moveSpellBolt('fire', action.bolt.origin, THREE.MathUtils.clamp((elapsed - .31) / .32, 0, 1), action.bolt.target);
      } else if (action.bolt) {
        this.art.hideSpellBolt();
        this.art.spell('fire', action.bolt.target, this.time, 1.05);
        this.events.sound('fire');
        action.bolt = undefined;
      }
      this.art.warmFrostSeal(THREE.MathUtils.smoothstep(elapsed, .64, 1.10));
      this.art.openCounterweightGate(THREE.MathUtils.smoothstep(elapsed, .99, 1.55), false);
      if (elapsed > 1.66) this.finishPropAction(true);
    } else {
      this.art.openCastleDoor(THREE.MathUtils.smoothstep(elapsed, .32, .99));
      const passage = this.art.castlePassage;
      if (!passage) this.finishPropAction(false);
      else if (action.crossing) {
        if (distance(this.player.object.position, passage) <= thresholdRange) this.finishPropAction(true);
        else if (!this.route.length) this.finishPropAction(false);
      } else if (elapsed >= 1.08) {
        action.crossing = true;
        if (!this.walkToMarker(passage, thresholdRange + .12)) this.finishPropAction(false);
      }
    }
  }

  takeMap(): Promise<boolean> {
    const point = this.art?.mapPosition;
    if (this.stageId !== 21 || !point || this.performing || !this.shown || this.paused) return Promise.resolve(false);
    this.clearInput();
    if (!this.walkToMarker(point, mapRange)) return Promise.resolve(false);
    return new Promise((resolve) => { this.mapPickup = { point, resolve }; });
  }

  private finishMapPickup(completed: boolean): void {
    const pickup = this.mapPickup;
    this.mapPickup = undefined;
    pickup?.resolve(completed);
  }

  private updateMapPickup(): void {
    const pickup = this.mapPickup;
    if (!pickup || !this.art) return;
    const player = this.player.object;
    if (pickup.started === undefined) {
      if (distance(player.position, pickup.point) > mapRange) {
        if (!this.route.length) this.finishMapPickup(false);
        return;
      }
      this.stopWalking();
      player.rotation.y = Math.atan2(pickup.point.x - player.position.x, pickup.point.z - player.position.z);
      this.player.animate('pickup', true);
      pickup.started = this.time;
      this.interacted = true;
    }
    const elapsed = this.time - pickup.started;
    const duration = this.player.duration('pickup');
    const grasp = duration * .45;
    if (elapsed >= grasp && !pickup.rustled) {
      this.events.sound('paper');
      pickup.rustled = true;
    }
    this.art.liftMap(this.player.keyHandPosition(this.keyHand), player.rotation.y, THREE.MathUtils.smoothstep(elapsed, grasp, grasp + .23));
    if (elapsed > duration + .35) this.finishMapPickup(true);
  }

  private updateArrival(): void {
    const arrival = this.arrival;
    if (!arrival || !this.opponent || !this.level || !this.art) return;
    const elapsed = this.time - arrival.started;
    const opened = THREE.MathUtils.smoothstep(elapsed, .06, .64) * (1 - THREE.MathUtils.smoothstep(elapsed, 1.14, 1.78));
    this.art.openCellGate(opened);
    if (elapsed > .22 && !arrival.latchHeard) {
      this.events.sound('door');
      arrival.latchHeard = true;
    }
    if (elapsed < .34) return;
    const p = this.opponent.object.position;
    const focus = this.level.focus;
    const travel = THREE.MathUtils.smoothstep(elapsed, .34, 2.17);
    p.set(THREE.MathUtils.lerp(arrival.gate.x, focus.x, travel), 0, THREE.MathUtils.lerp(arrival.gate.z - .58, focus.z, travel));
    const player = this.player.object.position;
    this.opponent.object.rotation.y = Math.atan2(player.x - p.x, player.z - p.z);
    if (travel < 1) {
      this.opponent.animate('walk');
      if (this.time >= arrival.footstep) {
        this.events.sound('stone-step');
        arrival.footstep = this.time + .37;
      }
    } else {
      this.opponent.animate('idle');
      this.arrival = undefined;
    }
  }

  private updateOpponentWalk(delta: number): void {
    const actor = this.opponent;
    const walk = this.opponentWalk;
    if (!actor || !walk) return;
    const position = actor.object.position;
    const waypoint = walk.route[0];
    if (!waypoint) {
      const player = this.player.object.position;
      actor.object.rotation.y = Math.atan2(player.x - position.x, player.z - position.z);
      actor.animate('idle');
      this.opponentWalk = undefined;
      return;
    }
    const distanceLeft = distance(position, waypoint);
    if (distanceLeft <= 2.65 * delta) {
      position.set(waypoint.x, 0, waypoint.z);
      walk.route.shift();
    } else {
      const fraction = 2.65 * delta / distanceLeft;
      actor.object.rotation.y = Math.atan2(waypoint.x - position.x, waypoint.z - position.z);
      position.x += (waypoint.x - position.x) * fraction;
      position.z += (waypoint.z - position.z) * fraction;
    }
    actor.animate('walk');
    if (this.time >= walk.footstep) {
      this.events.sound(this.art?.outdoors ? 'earth-step' : 'stone-step');
      walk.footstep = this.time + .38;
    }
  }

  private updateGuildFarewell(): void {
    if (this.guildFarewell === undefined || !this.opponent || !this.level) return;
    const elapsed = this.time - this.guildFarewell;
    const fade = THREE.MathUtils.smoothstep(elapsed, .37, 1.65);
    if (!this.reduced.matches) {
      const { x, z } = this.level.focus;
      this.opponent.object.position.set(x + .63 * fade, .44 * fade, z - .18 * fade);
    }
    this.opponent.fadeSpirit(1 - fade);
    if (fade >= 1) {
      this.interacted = true;
      this.guildFarewell = undefined;
    }
  }

  private updateCookieOffering(): void {
    if (this.stageId !== 43 || !this.art || !this.level) return;
    const point = this.level.focus;
    const offering = this.cookieOffering;
    const elapsed = offering ? this.time - offering.started : 0;
    const amount = this.interacted ? 1 : THREE.MathUtils.smoothstep(elapsed, .34, .63);
    const arrival = this.interacted ? 1 : THREE.MathUtils.smoothstep(elapsed, .76, 1.92);
    const lift = arrival * (1.91 + (this.reduced.matches ? 0 : .065 * Math.sin(this.time * 4)));
    this.art.placeCookie(this.player.keyHandPosition(this.keyHand), point, amount, this.player.object.rotation.y, lift);
    if (!offering || !this.opponent || !this.companion) return;
    if (amount === 1 && !offering.landed) {
      offering.landed = true;
      this.events.sound('cookie-tap');
      this.events.sound('ripples');
      this.art.spell('ripples', point, this.time, 1.52);
    }
    for (const twin of [this.opponent, this.companion]) {
      twin.fadeSpirit(arrival);
      if (!this.reduced.matches) twin.object.position.y = -.36 + .42 * arrival;
    }
    if (arrival === 1) {
      this.cookieOffering = undefined;
      this.interacted = true;
    }
  }

  private updateArenaVerdict(): void {
    const verdict = this.arenaVerdict;
    if (!verdict) return;
    const elapsed = this.time - verdict.started;
    this.art?.animateVerdict(elapsed, this.reduced.matches);
    if (!verdict.announced && elapsed >= .65) {
      verdict.announced = true;
      this.opponent?.animate('interact', true);
      this.events.sound('arena-bell');
    }
    if (elapsed >= 2.65) {
      this.arenaVerdict = undefined;
      this.interacted = true;
    }
  }

  private updateRubbleCast(): void {
    const cast = this.rubbleCast;
    if (!cast || !this.art || !this.level || !this.opponent) return;
    const elapsed = this.time - cast.started;
    this.art.animateRubble(elapsed, this.reduced.matches);
    if (!cast.sounded && elapsed >= .48) {
      cast.sounded = true;
      this.art.spell('ripples', this.level.focus, this.time, 1.36);
      this.events.sound('rubble');
    }
    if (!cast.fallen && elapsed >= 1.11) {
      cast.fallen = true;
      this.opponent.animate('fall', true);
    }
    if (elapsed >= 2.52) {
      this.rubbleCast = undefined;
      this.interacted = true;
    }
  }

  private updateGuardPursuit(delta: number): void {
    const pursuit = this.guardPursuit;
    const guard = this.opponent;
    if (!pursuit || !guard || !this.level) return;
    const position = guard.object.position;
    const player = this.player.object.position;
    if (distance(position, player) <= 1.12) {
      guard.object.rotation.y = Math.atan2(player.x - position.x, player.z - position.z);
      guard.animate('idle');
      return;
    }
    const reached = pursuit.route[0] && distance(position, pursuit.route[0]) < .19;
    if (reached) pursuit.route.shift();
    if (this.time >= pursuit.nextPath && (reached || !pursuit.route.length)) {
      pursuit.nextPath = this.time + .31;
      pursuit.route = pathTo(this.level, position, player) ?? [];
      pursuit.route.push({ x: player.x, z: player.z });
    }
    const waypoint = pursuit.route[0];
    if (!waypoint) return;
    const remaining = distance(position, waypoint);
    const fraction = remaining ? Math.min(1, 2.78 * delta / remaining) : 0;
    const dx = waypoint.x - position.x;
    const dz = waypoint.z - position.z;
    if (!this.move(position, dx * fraction, dz * fraction)) {
      if (delta > 0) pursuit.route.length = 0;
      guard.animate('idle');
      return;
    }
    guard.object.rotation.y = Math.atan2(dx, dz);
    guard.animate('walk');
    if (this.time >= pursuit.footstep) {
      pursuit.footstep = this.time + .36;
      this.events.sound('armor-step');
    }
  }

  duelAction(action: DuelAction): void {
    if (!this.duel || !this.opponent || this.paused || !this.shown) return;
    const previous = this.duel;
    this.duel = act(previous, action, this.time, this.encounterDistance());
    if (this.duel === previous) return;
    const p = this.player.object;
    const enemy = this.opponent.object.position;
    p.rotation.y = Math.atan2(enemy.x - p.position.x, enemy.z - p.position.z);
    this.dodgeStep = action === 'dodge'
      ? { x: -.55 * Math.sin(p.rotation.y), z: -.55 * Math.cos(p.rotation.y), started: this.time, progress: 0 }
      : undefined;
    const animation = action === 'strike' ? (previous.heavy ? 'heavy' : strikes[(this.duel.combo + 2) % 3]) : action;
    this.player.animate(animation, true);
    if (this.duel.feedback === 'guarded') this.events.sound(this.duel.warded ? 'ward' : 'parry');
    else if (action !== 'parry') this.events.sound(action);
    if (this.duel.feedback === 'finish') {
      this.opponent.animate('fall', true);
      if (this.stageId === 42) {
        this.clearInput();
        if (this.reduced.matches) this.opponent.poseFallen();
        else this.duelVictoryAt = this.time + Math.max(.7, this.opponent.duration('fall'));
      }
      this.events.sound('finish');
    } else if (this.duel.feedback === 'strike') this.opponent.animate('hit', true);
    this.publish();
  }

  private publish(): void {
    const encounter = this.stage?.encounter;
    let status: WorldStatus = { mode: 'quiet', label: '' };
    if (this.duelVictoryAt > this.time) {
      status = { mode: 'event', label: 'The Warden falls…' };
    } else if (this.duel) {
      const danger = isTelegraphing(this.duel, this.time);
      const cleaveCue = danger && incomingAttack(this.duel) === 'cleave';
      const remaining = this.duel.nextAttack - this.time;
      const parryCue = danger && !cleaveCue && remaining <= parryDuration * .83;
      let message = feedback[this.duel.feedback];
      if (this.duel.feedback === 'ready' && this.duel.attackPattern.includes('cleave')) {
        message = this.duel.warded ? 'Parry a strike or dodge a heavy swing to open the ward.' : 'Parry orange warnings. Dodge red warnings.';
      }
      if (this.duel.warded && this.duel.feedback === 'guarded') {
        message = 'The ward blocks your strike. Parry or dodge, then counter.';
      }
      const label = cleaveCue ? (remaining <= .3 ? 'Dodge now!' : 'Heavy swing incoming')
        : parryCue ? 'Parry now!' : danger ? 'Incoming strike!' : message;
      status = {
        mode: this.duel.health === 0 ? 'lost' : this.duel.enemyHealth === 0 ? 'won' : 'duel',
        label, duel: this.duel, danger, parryCue, cleaveCue,
      };
      if (danger && !this.lastWarning) this.events.sound(cleaveCue ? 'cleave' : 'windup');
      this.lastWarning = danger;
    } else if (this.guildFarewell !== undefined) {
      status = { mode: 'event', label: 'The envoy scatters into the wind…' };
    } else if (this.arenaVerdict) {
      status = { mode: 'event', label: this.arenaVerdict.announced ? 'The crowd is voting…' : 'The arena falls quiet…' };
    } else if (this.cookieOffering) {
      status = { mode: 'event', label: this.cookieOffering.landed ? 'The twins are arriving…' : 'Placing the cookie…' };
    } else if (this.rubbleCast) {
      status = { mode: 'event', label: this.rubbleCast.sounded ? 'The pillars are falling…' : 'Casting Rubble…' };
    } else if (this.hasCellKey && this.art?.cellExit) {
      status = {
        mode: this.encounterDistance() <= (this.gateUnlocked ? exitRange : gateRange) ? 'near' : 'away',
        label: this.gateUnlocked ? 'Leave the cell' : 'Unlock the gate',
      };
    } else if (this.stage?.exits?.length) {
      const exit = this.closestExit();
      const nearest = exit && distance(this.player.object.position, exit.point) <= exitRange ? exit : undefined;
      const lockedChoice = this.stage.counterweight?.unlockChoice;
      const locked = lockedChoice !== undefined && this.isLockedChoice(this.stageId, lockedChoice) ? lockedChoice : undefined;
      const lockedIndex = this.stage.exits.findIndex((candidate) => candidate.choice === locked);
      this.art?.showNearbyExit(this.stage.exits.findIndex((candidate) => candidate === nearest), lockedIndex);
      const mechanismPoint = this.counterweightTarget();
      const mechanismNear = Boolean(mechanismPoint && distance(this.player.object.position, mechanismPoint) <= counterweightRange);
      const mechanism = mechanismPoint ? this.counterweightPhase === 'rest'
        ? mechanismNear ? 'Cast Ripples' : 'Walk to the runestone'
        : mechanismNear ? 'Set the weight down' : 'Walk to the plate'
        : undefined;
      const inspection = !this.interacted && encounter?.kind === 'interact'
        ? this.encounterDistance() <= this.interactionRange ? encounter.label : encounter.approachLabel ?? 'Walk to the marker'
        : undefined;
      const result = this.interacted && encounter?.kind === 'interact' ? encounter.result : undefined;
      const guidance = this.stage.exits.length === 1 ? this.stage.exits[0].label : 'Choose a passage';
      const label = this.counterweightMoving ? (this.counterweightPhase === 'lifting' ? 'Lifting the runestone…' : 'Opening the left gate…')
        : this.counterweightPhase === 'carried' ? 'Carry the runestone to the plate'
        : locked !== undefined ? 'The left gate is locked' : nearest?.label ?? result ?? guidance;
      status = { mode: 'exits', label, exits: this.stage.exits, nearest, lockedChoice: locked, mechanism, inspection, busy: this.counterweightMoving };
    } else if (encounter && encounter.kind !== 'spell') {
      if (!this.interacted) {
        status = { mode: this.encounterDistance() <= this.interactionRange && (encounter.kind !== 'duel' || this.opponent) ? 'near' : 'away', label: encounter.label };
      } else if (encounter.kind === 'interact') {
        status = { mode: 'interacted', label: encounter.result };
      }
    }
    const detail = status.mode === 'exits' ? `${status.nearest?.choice}:${status.lockedChoice}:${status.mechanism}:${status.inspection}`
      : 'duel' in status ? `${status.duel.health}:${status.duel.enemyHealth}` : '';
    const key = `${status.mode}:${status.label}:${detail}`;
    if (key === this.lastStatus) return;
    this.lastStatus = key;
    this.events.status(status);
  }

  private move(position: THREE.Vector3, dx: number, dz: number): boolean {
    if (!this.level) return false;
    const x = position.x;
    const z = position.z;
    const next = { x: position.x + dx, z: position.z };
    if (canOccupy(this.level, next) && !this.art?.blocksGate(next)) position.x += dx;
    next.x = position.x;
    next.z += dz;
    if (canOccupy(this.level, next) && !this.art?.blocksGate(next)) position.z += dz;
    return Math.abs(position.x - x) + Math.abs(position.z - z) > .001;
  }

  private followCamera(fraction: number): void {
    if (!this.level) return;
    const p = this.player.object.position;
    const close = this.pickup?.phase === 'take' || this.pickup?.phase === 'unlock'
      || (this.propAction?.started !== undefined && !this.propAction.crossing) || this.mapPickup?.started !== undefined;
    this.closeup = THREE.MathUtils.lerp(this.closeup, close && !this.reduced.matches ? 1 : 0, fraction);
    const targetHeight = this.camera.aspect > 1.7 ? .72 : .95;
    const focus = this.propAction?.point ?? this.mapPickup?.point
      ?? (this.pickup?.phase === 'unlock' ? this.art?.cellExit : undefined) ?? this.level.focus;
    this.nextTarget.set(p.x * .62 + focus.x * .27, targetHeight, p.z * .62 + focus.z * .27);
    this.target.lerp(this.nextTarget, fraction);
    const portraitScale = this.stageId === 40 ? 1.52 : .68;
    const scale = 1 + Math.max(0, 1 - this.camera.aspect) * portraitScale;
    this.camera.position.copy(this.target).addScaledVector(cameraOffset, scale);
    if (this.art?.outdoors) this.camera.position.y = this.target.y + (this.stageId === 48 ? 3.45 : 4.25) * scale;
    this.closeCamera.copy(this.target).addScaledVector(this.stageId === 11 ? leverOffset : pickupOffset, scale);
    this.camera.position.lerp(this.closeCamera, this.closeup);
    this.camera.lookAt(this.target);
  }

  private showMarker(point?: Point): void {
    if (point) {
      this.camera.updateMatrixWorld();
      const screen = this.screenPoint.set(point.x, .06, point.z).project(this.camera);
      if (Math.abs(screen.z) < 1) {
        if (Math.abs(screen.x) < .97 && Math.abs(screen.y) < .97) {
          this.events.marker({ x: (screen.x + 1) * 50, y: (1 - screen.y) * 50 });
        } else {
          const inset = Math.min(.84 / Math.abs(screen.x), .66 / Math.abs(screen.y));
          const heading = Math.atan2(screen.x * this.camera.aspect, screen.y);
          this.events.marker({ x: (screen.x * inset + 1) * 50, y: (1 - screen.y * inset) * 50, heading });
        }
        return;
      }
    }
    this.events.marker();
  }

  private updatePlayer(delta: number): void {
    if (this.stage?.fatal || this.duel?.health === 0) return;
    if (this.dodgeStep) {
      const dodge = this.dodgeStep;
      const elapsed = Math.min(1, (this.time - dodge.started) / .22);
      const progress = Math.sin(elapsed * Math.PI / 2);
      const step = progress - dodge.progress;
      this.move(this.player.object.position, dodge.x * step, dodge.z * step);
      dodge.progress = progress;
      if (elapsed === 1) this.dodgeStep = undefined;
      return;
    }
    if (this.wakeAt) {
      if (this.time >= this.wakeAt) {
        this.wakeAt = 0;
        this.player.animate('rise', true);
        this.wakingUntil = this.time + this.player.duration('rise');
      }
      return;
    }
    if (this.time < this.wakingUntil || (this.pickup && this.pickup.phase !== 'approach')
      || (this.propAction?.started !== undefined && !this.propAction.crossing) || this.mapPickup?.started !== undefined || this.practiceCast
      || this.counterweightMoving || this.arenaVerdict || this.cookieOffering || this.rubbleCast || this.guildFarewell !== undefined) return;
    const x = Number(this.keys.has('KeyD') || this.keys.has('ArrowRight')) - Number(this.keys.has('KeyA') || this.keys.has('ArrowLeft'));
    const z = Number(this.keys.has('KeyS') || this.keys.has('ArrowDown')) - Number(this.keys.has('KeyW') || this.keys.has('ArrowUp'));
    const player = this.player.object;
    const direction = new THREE.Vector2();
    let throttle = 1;
    let remaining = Infinity;
    if (x || z) direction.addScaledVector(right, x).addScaledVector(down, z);
    else if (this.touch.lengthSq() > 0) {
      direction.addScaledVector(right, this.touch.x).addScaledVector(down, this.touch.y);
      throttle = this.touch.length();
    }
    else if (this.route.length) {
      if (this.approach && distance(player.position, this.approach.point) <= this.approach.range - .15) this.stopWalking();
      else if (distance(player.position, this.route[0]) < .18) this.route.shift();
      const point = this.route[0];
      if (point) {
        direction.set(point.x - player.position.x, point.z - player.position.z);
        remaining = direction.length();
      }
    }
    if (!direction.lengthSq()) { this.player.animate('idle'); return; }
    direction.normalize();
    const sprint = this.counterweightPhase !== 'carried'
      && (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || (!x && !z && this.touchSprinting));
    const speed = Math.min((sprint ? 5.5 : 3.4) * delta * throttle, remaining);
    const moved = this.move(player.position, direction.x * speed, direction.y * speed);
    player.rotation.y = Math.atan2(direction.x, direction.y);
    if (!moved) {
      if (delta > 0) this.stopWalking();
      this.player.animate('idle');
      return;
    }
    this.player.animate(sprint ? 'run' : 'walk');
    if (this.stageId === 10 && !this.guardPursuit) {
      this.guardPursuit = { route: [], nextPath: this.time + .36, footstep: this.time + .58 };
    }
    if (this.time >= this.nextFootstep) {
      this.nextFootstep = this.time + (sprint ? .255 : .37) / Math.max(throttle, .42);
      this.events.sound(this.art?.outdoors ? 'earth-step' : 'stone-step');
    }
  }

  private updateDuel(delta: number): void {
    if (!this.duel || !this.opponent || isFinished(this.duel)) return;
    const enemy = this.opponent.object;
    const player = this.player.object.position;
    const space = this.encounterDistance();
    const windingUp = isTelegraphing(this.duel, this.time);
    const cleave = incomingAttack(this.duel) === 'cleave';
    enemy.rotation.y = Math.atan2(player.x - enemy.position.x, player.z - enemy.position.z);
    if (space > strikeRange * .77 && !windingUp) {
      this.move(enemy.position, (player.x - enemy.position.x) / space * delta * 2.2, (player.z - enemy.position.z) / space * delta * 2.2);
      this.opponent.animate('walk');
    } else this.opponent.animate(windingUp ? 'hold' : 'idle');
    const previous = this.duel;
    const lead = cleave ? .61 : .38;
    if (previous.nextAttack - this.time <= lead && this.animatedAttack !== previous.nextAttack) {
      this.opponent.animate(cleave ? 'heavy' : 'strike', true);
      this.animatedAttack = previous.nextAttack;
    }
    this.duel = advanceDuel(previous, this.time, this.encounterDistance());
    if (this.duel === previous) return;
    if (this.duel.feedback === 'deflect') this.events.sound('parry');
    if (this.duel.health < previous.health) {
      this.player.animate(this.duel.health === 0 ? 'fall' : 'hit', true);
      this.events.sound('hit');
    }
  }

  private frame = (stamp: number): void => {
    const activeDuel = Boolean(this.duel && !isFinished(this.duel));
    const frameLimit = activeDuel ? .05 : .24;
    const delta = this.lastStamp ? Math.min(frameLimit, (stamp - this.lastStamp) / 1000) : 0;
    this.lastStamp = stamp;
    if (!this.level || !this.art || !this.shown || this.paused || document.hidden) return;
    const steps = Math.max(1, Math.ceil(delta / .05));
    const step = delta / steps;
    for (let i = 0; i < steps; i++) {
      this.time += step;
      this.updateArrival();
      this.updateOpponentWalk(step);
      this.updateGuildFarewell();
      this.updatePlayer(step);
      this.updateTemplePassage();
      this.updateGuardPursuit(step);
      this.updateDuel(step);
      this.player.update(step);
      this.updateCookieOffering();
      this.updateRubbleCast();
      this.updateArenaVerdict();
      this.updatePickup();
      this.updatePropAction();
      this.updateMapPickup();
      this.updateCast();
      this.updateCounterweight();
      this.checkCellExit();
      this.checkPassages();
      this.opponent?.update(step);
      this.companion?.update(step);
    }
    if (this.time >= this.nextAmbientCheck) {
      this.nextAmbientCheck = this.time + .25;
      this.events.ambient(this.art.outdoors, this.art.nearbyFire(this.player.object.position));
    }
    const active = Boolean(this.duel && !isFinished(this.duel));
    const danger = this.duel && isTelegraphing(this.duel, this.time) ? incomingAttack(this.duel) : undefined;
    const marker = !this.leftCell && !this.templePassage && !this.arenaVerdict && !this.cookieOffering && !this.rubbleCast && this.guildFarewell === undefined && Boolean(this.hasCellKey || this.counterweightTarget()
      || (this.stage?.encounter && this.stage.encounter.kind !== 'spell' && !this.interacted && (!this.duel || active)));
    this.art.setFocus(this.encounterPoint() ?? this.level.focus);
    if (this.opponent) {
      this.art.updateWard(this.opponent.object.position, !this.interacted && !this.duel?.heavy && this.duel?.enemyHealth !== 0,
        this.time, delta, this.reduced.matches);
    }
    this.art.setDestination(this.approach ? undefined : this.route.at(-1));
    this.art.update(this.time, this.reduced.matches, marker, this.encounterDistance() <= this.interactionRange, danger);
    this.followCamera(this.reduced.matches ? 1 : 1 - Math.exp(-delta * 4));
    this.publish();
    this.showMarker(marker && !this.duel && !this.performing ? this.encounterPoint() : undefined);
    this.renderer.render(this.scene, this.camera);
  };

  dispose(): void {
    this.change++;
    this.finishPickup(false);
    this.finishPropAction(false);
    this.finishMapPickup(false);
    this.finishCast(false);
    this.finishTemplePassage(false);
    this.resize.disconnect();
    this.renderer.domElement.removeEventListener('webglcontextlost', this.contextLost);
    this.renderer.setAnimationLoop(null);
    this.art?.dispose();
    this.opponent?.dispose();
    this.companion?.dispose();
    this.player.dispose();
    this.renderer.dispose();
    this.host.replaceChildren();
  }
}
