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
const rogueGear = ['1H_Crossbow', '2H_Crossbow', 'Throwable'];
let shadowTexture: THREE.CanvasTexture | undefined;
const unusedGear: Partial<Record<Character, readonly string[]>> = {
  player: rogueGear,
  hooded: rogueGear,
  mage: ['Spellbook_open', 'Spellbook', '1H_Wand'],
  guard: ['1H_Sword_Offhand', '2H_Sword', 'Rectangle_Shield', 'Round_Shield', 'Spike_Shield'],
};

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

function contactShadow(): THREE.CanvasTexture {
  if (shadowTexture) return shadowTexture;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const context = canvas.getContext('2d')!;
  const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 31);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(.4, 'rgba(255,255,255,.78)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 64, 64);
  return shadowTexture = new THREE.CanvasTexture(canvas);
}

type ClothPalette = 'traveler' | 'imral-hood' | 'imral-cape';

function recolorCloth(original: THREE.Texture, palette: ClothPalette): THREE.CanvasTexture | undefined {
  const image = original.image as HTMLImageElement | ImageBitmap | undefined;
  if (!image?.width || !image.height) return undefined;
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext('2d');
  if (!context) return undefined;
  context.drawImage(image, 0, 0);
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  for (let index = 0; index < pixels.data.length; index += 4) {
    const red = pixels.data[index];
    const green = pixels.data[index + 1];
    const blue = pixels.data[index + 2];
    const cloth = palette === 'imral-cape'
      ? THREE.MathUtils.smoothstep(Math.min(red - green, blue - green + 28), 22, 58)
      : THREE.MathUtils.smoothstep(Math.min(green - red, green - blue + 12), 13, 37);
    let tintedRed: number;
    let tintedGreen: number;
    let tintedBlue: number;
    if (palette === 'imral-hood') {
      tintedRed = green * .61 + red * .19;
      tintedGreen = green * .34 + blue * .15;
      tintedBlue = green * .85 + blue * .17;
    } else if (palette === 'imral-cape') {
      tintedRed = red * .34 + blue * .19;
      tintedGreen = red * .47 + green * .18;
      tintedBlue = red * .75 + blue * .22;
    } else {
      tintedRed = green * 1.12 + red * .24;
      tintedGreen = green * .49 + red * .12;
      tintedBlue = blue * .76 + red * .13;
    }
    pixels.data[index] = THREE.MathUtils.lerp(red, tintedRed, cloth);
    pixels.data[index + 1] = THREE.MathUtils.lerp(green, tintedGreen, cloth);
    pixels.data[index + 2] = THREE.MathUtils.lerp(blue, tintedBlue, cloth);
  }
  context.putImageData(pixels, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = original.colorSpace;
  texture.flipY = original.flipY;
  texture.magFilter = original.magFilter;
  texture.minFilter = original.minFilter;
  texture.wrapS = original.wrapS;
  texture.wrapT = original.wrapT;
  texture.generateMipmaps = original.generateMipmaps;
  return texture;
}

export class Actor {
  readonly object = new THREE.Group();
  private readonly mixer: THREE.AnimationMixer;
  private readonly figure: THREE.Object3D;
  private readonly shadow: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly hand?: THREE.Object3D;
  private readonly additions: Array<{ dispose: () => void }> = [];
  private readonly spiritMaterials: THREE.MeshStandardMaterial[] = [];
  private readonly actions = new Map<AnimationName, THREE.AnimationAction>();
  private current?: THREE.AnimationAction;
  private transient = false;
  private dead = false;

  private constructor(gltf: GLTF, character: Character, imralHood?: GLTF) {
    const figure = this.figure = clone(gltf.scene);
    this.hand = figure.getObjectByName('handslotr') ?? figure.getObjectByName('handslot.r');
    for (const name of unusedGear[character] ?? []) {
      const gear = figure.getObjectByName(name);
      if (gear) gear.visible = false;
    }
    if (imralHood) this.dressImral(imralHood);
    const bounds = new THREE.Box3().setFromObject(figure);
    figure.position.y = -Math.min(bounds.min.y, 0);
    const shadow = this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.65, 1.43), new THREE.MeshBasicMaterial({
      color: 0x080e0c, map: contactShadow(), transparent: true, opacity: .60, depthWrite: false,
    }));
    shadow.position.set(-.045, .036, -.02);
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

  static async create(character: Character, imral = false): Promise<Actor> {
    const [gltf, hood] = await Promise.all([load(character), imral ? load('hooded') : undefined]);
    return new Actor(gltf, character, hood);
  }

  update(delta: number): void { this.mixer.update(delta); }

  duration(animation: AnimationName): number { return this.actions.get(animation)?.getClip().duration ?? 0; }

  keyHandPosition(target: THREE.Vector3): THREE.Vector3 {
    if (this.hand) return this.hand.getWorldPosition(target);
    return target.copy(this.object.position).add(new THREE.Vector3(.22, .92, 0));
  }

  private dressImral(hooded: GLTF): void {
    const head = this.figure.getObjectByName('Mage_Head');
    const hood = hooded.scene.getObjectByName('Rogue_Head_Hooded');
    const bone = this.figure.getObjectByName('head');
    if (!(head instanceof THREE.SkinnedMesh) || !(hood instanceof THREE.SkinnedMesh) || !head.parent || !bone) return;
    const replacement = hood.clone();
    replacement.name = 'Imral_Hood';
    // Both KayKit characters use the same ordered joint list and bind pose.
    replacement.bind(head.skeleton, head.bindMatrix);
    if (hood.material instanceof THREE.MeshStandardMaterial) {
      const cloth = hood.material.clone();
      const texture = cloth.map && recolorCloth(cloth.map, 'imral-hood');
      if (texture) {
        cloth.map = texture;
        this.additions.push(texture);
      } else cloth.color.setHex(0xa6a0ae);
      replacement.material = cloth;
      this.additions.push(cloth);
    }
    head.parent.add(replacement);
    head.removeFromParent();
    this.figure.getObjectByName('Mage_Hat')?.removeFromParent();
    const cape = this.figure.getObjectByName('Mage_Cape');
    if (cape instanceof THREE.Mesh && cape.material instanceof THREE.MeshStandardMaterial && cape.material.map) {
      const texture = recolorCloth(cape.material.map, 'imral-cape');
      if (texture) {
        const material = cape.material.clone();
        material.map = texture;
        cape.material = material;
        this.additions.push(texture, material);
      }
    }

    const lens = new THREE.SphereGeometry(1, 12, 8);
    const leather = new THREE.MeshLambertMaterial({ color: 0x2b2624 });
    const eyePatch = new THREE.Mesh(lens, leather);
    eyePatch.position.set(-.176, .39, .508);
    eyePatch.scale.set(.158, .113, .056);
    eyePatch.rotation.z = -.14;
    bone.add(eyePatch);
    const band = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-.43, .46, .28), new THREE.Vector3(-.30, .42, .47), new THREE.Vector3(-.16, .39, .53),
      new THREE.Vector3(.075, .49, .53), new THREE.Vector3(.31, .55, .38),
    ]);
    const strap = new THREE.TubeGeometry(band, 19, .021, 6);
    bone.add(new THREE.Mesh(strap, leather));
    const brass = new THREE.MeshLambertMaterial({ color: 0xaf885b });
    const rivet = new THREE.Mesh(lens, brass);
    rivet.position.set(-.255, .416, .551);
    rivet.scale.setScalar(.025);
    bone.add(rivet);
    this.additions.push(lens, leather, strap, brass);
  }

  showBlades(visible: boolean): void {
    for (const name of ['Knife', 'Knife_Offhand']) {
      const blade = this.figure.getObjectByName(name);
      if (blade) blade.visible = visible;
    }
  }

  dressTraveler(): void {
    const cloth = new Map<THREE.Texture, THREE.CanvasTexture | undefined>();
    this.figure.traverse((part) => {
      if (!(part instanceof THREE.Mesh) || !(part.material instanceof THREE.MeshStandardMaterial)) return;
      const original = part.material.map;
      if (!original) return;
      if (!cloth.has(original)) {
        const texture = recolorCloth(original, 'traveler');
        cloth.set(original, texture);
        if (texture) this.additions.push(texture);
      }
      const texture = cloth.get(original);
      if (!texture) return;
      const material = part.material.clone();
      material.map = texture;
      part.material = material;
      this.additions.push(material);
    });
    this.showBlades(false);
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
        this.spiritMaterials.push(material);
      }
      this.additions.push(material);
      part.material = material;
    });
    if (kind === 'warden') this.object.scale.setScalar(1.48);
    if (kind === 'ghost') {
      this.figure.position.y += .16;
      this.shadow.visible = false;
    }
    if (kind === 'demon') this.object.scale.setScalar(1.33);
  }

  fadeSpirit(opacity: number): void {
    for (const material of this.spiritMaterials) material.opacity = .59 * opacity;
    this.object.visible = opacity > 0;
  }

  setHeightScale(scale: number): void { this.object.scale.multiplyScalar(scale); }

  reset(): void {
    this.dead = this.transient = false;
    this.animate('idle');
  }

  poseFallen(): void {
    this.animate('fall', true);
    this.update(this.duration('fall'));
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
    this.shadow.geometry.dispose();
    this.shadow.material.dispose();
    this.additions.forEach((resource) => resource.dispose());
    this.object.removeFromParent();
  }
}
