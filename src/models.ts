import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { characterClips, type AnimationName } from './animation-names';
import type { Character } from './scene-stage';

export const props = ['wall', 'arch', 'grate', 'floor', 'torch', 'bed', 'barrel', 'crate', 'bookshelf', 'table', 'key', 'banner', 'column', 'candle', 'chest'] as const;
export type Prop = typeof props[number];
const loader = new GLTFLoader();
const loaded = new Map<string, Promise<GLTF>>();
const models = new Map<Prop, THREE.Group>();

function load(name: Prop | Character): Promise<GLTF> {
  const existing = loaded.get(name);
  if (existing) return existing;
  const pending = loader.loadAsync(`${import.meta.env.BASE_URL}models/${name}.glb`).catch((error: unknown) => {
    loaded.delete(name);
    throw error;
  });
  loaded.set(name, pending);
  return pending;
}

export async function loadProps(): Promise<void> {
  await Promise.all(props.map(async (name) => { models.set(name, (await load(name)).scene); }));
}

export function propModel(name: Prop): THREE.Group { return models.get(name)!; }

export class Actor {
  readonly object = new THREE.Group();
  private readonly mixer: THREE.AnimationMixer;
  private readonly figure: THREE.Object3D;
  private readonly additions: Array<{ dispose: () => void }> = [];
  private readonly actions = new Map<AnimationName, THREE.AnimationAction>();
  private current?: THREE.AnimationAction;
  private transient = false;
  private dead = false;

  private constructor(gltf: GLTF, character: Character) {
    const figure = this.figure = clone(gltf.scene);
    if (character === 'mage') {
      for (const name of ['Spellbook_open', 'Spellbook']) figure.getObjectByName(name)?.removeFromParent();
    }
    const bounds = new THREE.Box3().setFromObject(figure);
    figure.position.y = -Math.min(bounds.min.y, 0);
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(.68, 24), new THREE.MeshBasicMaterial({ color: 0x080e0c, transparent: true, opacity: .43, depthWrite: false }));
    shadow.position.y = .035;
    shadow.rotation.x = -Math.PI / 2;
    this.object.add(shadow, figure);
    this.object.scale.setScalar(character === 'mage' ? 1.25 : 1.16);
    this.mixer = new THREE.AnimationMixer(figure);
    for (const [name, clipName] of Object.entries(characterClips)) {
      const clip = THREE.AnimationClip.findByName(gltf.animations, clipName);
      if (clip) this.actions.set(name as AnimationName, this.mixer.clipAction(clip));
    }
    this.mixer.addEventListener('finished', (event) => {
      if (event.action === this.current) this.transient = false;
    });
    this.animate('idle');
  }

  static async create(character: Character): Promise<Actor> { return new Actor(await load(character), character); }

  update(delta: number): void { this.mixer.update(delta); }

  showBlades(visible: boolean): void {
    for (const name of ['Knife', 'Knife_Offhand']) {
      const blade = this.figure.getObjectByName(name);
      if (blade) blade.visible = visible;
    }
  }

  style(kind: 'ghost' | 'demon' | 'warden'): void {
    this.figure.traverse((part) => {
      if (!(part instanceof THREE.Mesh) || !(part.material instanceof THREE.MeshStandardMaterial)) return;
      const material = part.material.clone();
      material.color.setHex(kind === 'ghost' ? 0x98e7ce : kind === 'demon' ? 0xd77760 : 0x9da594);
      if (kind === 'ghost') {
        material.transparent = true;
        material.opacity = .59;
        material.depthWrite = false;
        material.emissive.setHex(0x173b34);
      }
      this.additions.push(material);
      part.material = material;
    });
    if (kind === 'warden') this.object.scale.setScalar(1.48);
    if (kind === 'ghost') this.figure.position.y += .16;
    if (kind === 'demon') this.object.scale.setScalar(1.33);
  }

  reset(): void {
    this.dead = this.transient = false;
    this.animate('idle');
  }

  animate(name: AnimationName, once = false): void {
    if (this.dead || (this.transient && !once)) return;
    const next = this.actions.get(name);
    if (!next || (this.current === next && !once)) return;
    if (this.current && this.current !== next) this.current.fadeOut(.11);
    this.current = next;
    this.transient = once;
    this.dead = name === 'fall';
    next.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
    next.clampWhenFinished = once;
    next.fadeIn(.09).play();
  }

  dispose(): void {
    this.mixer.stopAllAction();
    const shadow = this.object.children[0] as THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
    shadow.geometry.dispose();
    shadow.material.dispose();
    this.additions.forEach((resource) => resource.dispose());
    this.object.removeFromParent();
  }
}
