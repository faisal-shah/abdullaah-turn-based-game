import * as THREE from 'three';
import { act, advanceDuel, beginDuel, isFinished, isTelegraphing, strikeRange, type Duel, type DuelAction, type DuelFeedback } from './combat';
import { distance, canOccupy, loadLevel, pathTo, type Level, type Point } from './levels';
import { Actor, loadProps } from './models';
import { LevelArt } from './level-art';
import type { SceneStage } from './scene-stage';
import type { AnimationName } from './animation-names';

export type WorldStatus =
  | { mode: 'quiet' | 'away' | 'near' | 'interacted'; label: string }
  | { mode: 'duel' | 'won' | 'lost'; label: string; duel: Duel; danger: boolean };

interface WorldEvents {
  status: (status: WorldStatus) => void;
  sound: (event: 'interact' | 'strike' | 'parry' | 'hit' | 'finish') => void;
  unavailable: () => void;
}

const feedback: Record<DuelFeedback, string> = {
  ready: 'Watch for the orange warning. Parry just before the strike.', strike: 'Strike landed.',
  miss: 'Out of range. Move closer.', parry: 'Parry ready.', dodge: 'You dodge back.',
  deflect: 'Parried. Strike now for a heavy hit.', evade: 'You avoided the strike.',
  hit: 'You took a hit.', finish: 'Duel won.', fall: 'You fell in the duel.',
};

const strikes: AnimationName[] = ['strike', 'thrust', 'sweep'];
const imralScenes = new Set([1, 3, 4, 6, 8, 11, 13, 14, 16, 24, 28, 29, 30, 38]);
const movement = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'ShiftLeft', 'ShiftRight']);
const cameraOffset = new THREE.Vector3(5.6, 7.5, 10.3);
const right = new THREE.Vector2(cameraOffset.z, -cameraOffset.x).normalize();
const down = new THREE.Vector2(cameraOffset.x, cameraOffset.z).normalize();

export class World {
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(39, 1, .1, 75);
  private readonly renderer: THREE.WebGLRenderer;
  private readonly hemisphere = new THREE.HemisphereLight(0xb3d1d7, 0x726052, 2.1);
  private readonly sunlight = new THREE.DirectionalLight(0xdce5dc, 2.3);
  private readonly keys = new Set<string>();
  private route: Point[] = [];
  private readonly target = new THREE.Vector3();
  private readonly nextTarget = new THREE.Vector3();
  private readonly reduced = matchMedia('(prefers-reduced-motion: reduce)');
  private readonly resize: ResizeObserver;
  private level?: Level;
  private art?: LevelArt;
  private stage?: SceneStage;
  private opponent?: Actor;
  private companion?: Actor;
  private duel?: Duel;
  private interacted = false;
  private stageId = 0;
  private change = 0;
  private time = 0;
  private lastStamp = 0;
  private paused = false;
  private shown = true;
  private low = false;
  private lastStatus = '';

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

  async enter(sceneId: number, stage: SceneStage): Promise<void> {
    const change = ++this.change;
    this.stage = stage;
    this.stageId = sceneId;
    this.interacted = false;
    this.route = [];
    this.duel = undefined;
    this.lastStatus = '';
    this.art?.dispose();
    this.opponent?.dispose();
    this.opponent = undefined;
    this.companion?.dispose();
    this.companion = undefined;
    this.level = loadLevel(stage.level);
    this.art = new LevelArt(this.level, stage, sceneId);
    this.scene.add(this.art.object);
    this.scene.background = this.art.background;
    this.scene.fog = new THREE.FogExp2(this.art.background, ['yard', 'wilds', 'village', 'battlefield'].includes(this.level.theme) ? .029 : .046);
    this.hemisphere.color.copy(this.art.light);
    this.player.reset();
    this.player.showBlades([7, 8, 15, 16, 17, 24, 29, 30, 39, 41, 42, 44, 45, 46, 48].includes(sceneId));
    const { spawn, focus } = this.level;
    this.player.object.position.set(spawn.x, 0, spawn.z);
    this.player.object.rotation.y = Math.atan2(focus.x - spawn.x, focus.z - spawn.z);
    if (stage.fatal) this.player.animate('fall', true);
    this.followCamera(1);
    this.publish();
    if (!stage.character) return;
    const opponent = await Actor.create(stage.character, stage.character === 'mage' && imralScenes.has(sceneId));
    if (change !== this.change) { opponent.dispose(); return; }
    opponent.object.position.set(focus.x, 0, focus.z);
    opponent.object.rotation.y = Math.atan2(spawn.x - focus.x, spawn.z - focus.z);
    if (stage.character === 'skeleton' && [12, 21, 25].includes(sceneId)) opponent.animate('fall', true);
    if (sceneId === 40) opponent.style('ghost');
    if (sceneId === 36) opponent.style('demon');
    if (sceneId === 42 || sceneId === 46) opponent.style('warden');
    if (sceneId === 42) opponent.animate('fall', true);
    this.opponent = opponent;
    this.scene.add(opponent.object);
    if (sceneId === 37) {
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

  setVisible(visible: boolean): void { this.shown = visible; if (!visible) this.clearInput(); }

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
    if (pressed) { this.keys.add(code); if (!code.startsWith('Shift')) this.route = []; }
    else this.keys.delete(code);
    return true;
  }

  clearInput(): void { this.keys.clear(); this.route = []; }

  private encounterDistance(): number {
    return this.level ? distance(this.player.object.position, this.opponent?.object.position ?? this.level.focus) : Infinity;
  }

  interact(): void {
    const encounter = this.stage?.encounter;
    if (!encounter || encounter.kind === 'spell' || this.interacted || this.paused || !this.shown) return;
    if (encounter.kind === 'duel' && this.duel?.health === 0) {
      this.opponent?.reset();
      this.player.reset();
      this.duel = undefined;
    }
    if (this.duel) return;
    if (this.encounterDistance() > 2.75 && this.level) {
      this.route = pathTo(this.level, this.player.object.position, this.opponent?.object.position ?? this.level.focus);
      return;
    }
    this.route = [];
    if (encounter.kind === 'duel') {
      if (!this.opponent) return;
      const enemyHealth = this.stageId === 7 ? 4 : this.stageId === 44 ? 7 : 5;
      this.duel = beginDuel(this.time, enemyHealth);
    } else {
      this.player.animate('interact', true);
      this.interacted = true;
    }
    this.events.sound('interact');
    this.publish();
  }

  cast(word: 'fire' | 'ripples'): void {
    if (!this.level || !this.art) return;
    this.player.animate('spell', true);
    this.art.spell(word, this.level.focus, this.time);
  }

  pullKeys(): boolean {
    if (this.stageId !== 2 || !this.art || this.paused || !this.shown) return false;
    this.player.animate('spell', true);
    this.art.pullKey(this.player.object.position, this.time);
    this.interacted = true;
    this.route = [];
    this.publish();
    return true;
  }

  takeKeys(): void {
    this.player.animate('interact', true);
    this.art?.collectKey();
    this.route = [];
  }

  duelAction(action: DuelAction): void {
    if (!this.duel || !this.opponent || this.paused || !this.shown) return;
    const previous = this.duel;
    this.duel = act(previous, action, this.time, this.encounterDistance());
    if (this.duel === previous) return;
    const p = this.player.object;
    const enemy = this.opponent.object.position;
    p.rotation.y = Math.atan2(enemy.x - p.position.x, enemy.z - p.position.z);
    if (action === 'dodge') this.move(p.position, Math.sin(p.rotation.y) * -.55, Math.cos(p.rotation.y) * -.55);
    const animation = action === 'strike' ? (previous.heavy ? 'heavy' : strikes[(this.duel.combo + 2) % 3]) : action;
    this.player.animate(animation, true);
    if (action === 'strike') this.events.sound('strike');
    if (this.duel.feedback === 'finish') {
      this.opponent.animate('fall', true);
      this.events.sound('finish');
    } else if (this.duel.feedback === 'strike') this.opponent.animate('hit', true);
    this.publish();
  }

  private publish(): void {
    const encounter = this.stage?.encounter;
    let status: WorldStatus = { mode: 'quiet', label: '' };
    if (this.duel) {
      const danger = isTelegraphing(this.duel, this.time);
      status = {
        mode: this.duel.health === 0 ? 'lost' : this.duel.enemyHealth === 0 ? 'won' : 'duel',
        label: danger ? 'Incoming strike!' : feedback[this.duel.feedback], duel: this.duel, danger,
      };
    } else if (encounter?.kind === 'spell') {
      status = { mode: 'quiet', label: '' };
    } else if (encounter) {
      status = this.interacted ? { mode: 'interacted', label: encounter.result ?? '' }
        : { mode: this.encounterDistance() <= 2.75 && (encounter.kind !== 'duel' || this.opponent) ? 'near' : 'away', label: encounter.label };
    }
    const key = `${status.mode}:${status.label}:${'duel' in status ? `${status.duel.health}:${status.duel.enemyHealth}` : ''}`;
    if (key === this.lastStatus) return;
    this.lastStatus = key;
    this.events.status(status);
  }

  private move(position: THREE.Vector3, dx: number, dz: number): void {
    if (!this.level) return;
    if (canOccupy(this.level, { x: position.x + dx, z: position.z })) position.x += dx;
    if (canOccupy(this.level, { x: position.x, z: position.z + dz })) position.z += dz;
  }

  private followCamera(fraction: number): void {
    if (!this.level) return;
    const p = this.player.object.position;
    this.nextTarget.set(p.x * .62 + this.level.focus.x * .27, .95, p.z * .62 + this.level.focus.z * .27);
    this.target.lerp(this.nextTarget, fraction);
    this.camera.position.copy(this.target).addScaledVector(cameraOffset, this.camera.aspect < .95 ? 1.13 : 1);
    this.camera.lookAt(this.target);
  }

  private updatePlayer(delta: number): void {
    if (this.stage?.fatal || this.duel?.health === 0) return;
    const x = Number(this.keys.has('KeyD') || this.keys.has('ArrowRight')) - Number(this.keys.has('KeyA') || this.keys.has('ArrowLeft'));
    const z = Number(this.keys.has('KeyS') || this.keys.has('ArrowDown')) - Number(this.keys.has('KeyW') || this.keys.has('ArrowUp'));
    const player = this.player.object;
    const direction = new THREE.Vector2();
    if (x || z) direction.addScaledVector(right, x).addScaledVector(down, z);
    else if (this.route.length) {
      if (this.encounterDistance() <= 2.4) this.route = [];
      else if (distance(player.position, this.route[0]) < .18) this.route.shift();
      const point = this.route[0];
      if (point) direction.set(point.x - player.position.x, point.z - player.position.z);
    }
    if (!direction.lengthSq()) { this.player.animate('idle'); return; }
    direction.normalize();
    const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const speed = (sprint ? 5.5 : 3.4) * delta;
    this.move(player.position, direction.x * speed, direction.y * speed);
    player.rotation.y = Math.atan2(direction.x, direction.y);
    this.player.animate(sprint ? 'run' : 'walk');
  }

  private updateDuel(delta: number): void {
    if (!this.duel || !this.opponent || isFinished(this.duel)) return;
    const enemy = this.opponent.object;
    const player = this.player.object.position;
    const space = this.encounterDistance();
    const windingUp = isTelegraphing(this.duel, this.time);
    enemy.rotation.y = Math.atan2(player.x - enemy.position.x, player.z - enemy.position.z);
    if (space > strikeRange * .77 && !windingUp) {
      this.move(enemy.position, (player.x - enemy.position.x) / space * delta * 2.2, (player.z - enemy.position.z) / space * delta * 2.2);
      this.opponent.animate('walk');
    } else this.opponent.animate(windingUp ? 'hold' : 'idle');
    const previous = this.duel;
    this.duel = advanceDuel(previous, this.time, this.encounterDistance());
    if (this.duel === previous) return;
    this.opponent.animate('strike', true);
    if (this.duel.feedback === 'deflect') this.events.sound('parry');
    if (this.duel.health < previous.health) {
      this.player.animate(this.duel.health === 0 ? 'fall' : 'hit', true);
      this.events.sound('hit');
    }
  }

  private frame = (stamp: number): void => {
    const delta = this.lastStamp ? Math.min(.05, (stamp - this.lastStamp) / 1000) : 0;
    this.lastStamp = stamp;
    if (!this.level || !this.art || !this.shown || this.paused || document.hidden) return;
    this.time += delta;
    this.updatePlayer(delta);
    this.updateDuel(delta);
    this.player.update(delta);
    this.opponent?.update(delta);
    this.companion?.update(delta);
    const active = Boolean(this.duel && !isFinished(this.duel));
    const danger = Boolean(this.duel && isTelegraphing(this.duel, this.time));
    const marker = Boolean(this.stage?.encounter && this.stage.encounter.kind !== 'spell' && !this.interacted && (!this.duel || active));
    this.art.setFocus(this.opponent?.object.position ?? this.level.focus);
    this.art.update(this.time, this.reduced.matches, marker, this.encounterDistance() <= 2.75, danger);
    this.followCamera(this.reduced.matches ? 1 : 1 - Math.exp(-delta * 4));
    this.publish();
    this.renderer.render(this.scene, this.camera);
  };

  dispose(): void {
    this.change++;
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
