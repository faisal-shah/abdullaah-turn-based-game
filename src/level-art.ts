import * as THREE from 'three';
import type { Level, Point, Theme, Tile } from './levels';
import { tileSize } from './levels';
import { propModel, type Prop } from './models';
import type { SceneStage } from './scene-stage';

const wood = 0x745339;
const iron = 0x465054;
const stone = 0x4a5652;
const themes: Record<Theme, { background: number; floor: number; wall: number; light: number; outdoors?: boolean }> = {
  dungeon: { background: 0x172a2b, floor: 0x9baca8, wall: 0x8aaba8, light: 0x9dc8d3 },
  library: { background: 0x302722, floor: 0xc4a487, wall: 0xb8a694, light: 0xdab293 },
  yard: { background: 0x293d30, floor: 0x576645, wall: 0xabb48b, light: 0xe4cf9e, outdoors: true },
  school: { background: 0x252f42, floor: 0x9aaac5, wall: 0xa1aeca, light: 0xbdd2ff },
  castle: { background: 0x293440, floor: 0xaeadbd, wall: 0xaab2c4, light: 0xb8cbdb },
  wilds: { background: 0x48362a, floor: 0x885f44, wall: 0xba9766, light: 0xffd395, outdoors: true },
  village: { background: 0x4b3c2b, floor: 0x766444, wall: 0xcfaa76, light: 0xffd4a0, outdoors: true },
  battlefield: { background: 0x354142, floor: 0x59635c, wall: 0x8a9a9d, light: 0xc1d4e4, outdoors: true },
  keep: { background: 0x19332e, floor: 0x9db5a8, wall: 0x8eac9f, light: 0x9cc5b6 },
  enemy: { background: 0x382933, floor: 0xbaa0ad, wall: 0xbe9eb2, light: 0xe1b8ca },
};

interface Instance { matrix: THREE.Matrix4; color: THREE.Color }
interface Batch { geometry: THREE.BufferGeometry; material: THREE.Material | THREE.Material[]; instances: Instance[] }
const box = new THREE.BoxGeometry();
const rock = new THREE.DodecahedronGeometry(1, 0);
const cone = new THREE.ConeGeometry(1, 1, 6);
const cylinder = new THREE.CylinderGeometry(1, 1, 1, 9);
const simple = new THREE.MeshLambertMaterial();
const axis = new THREE.Vector3(0, 1, 0);

function matrix(x: number, y: number, z: number, sx: number, sy: number, sz: number, angle: number): THREE.Matrix4 {
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(axis, angle), new THREE.Vector3(sx, sy, sz));
}

interface Torch { flame: THREE.Mesh; light?: THREE.PointLight; seed: number }

export class LevelArt {
  readonly object = new THREE.Group();
  readonly background: THREE.Color;
  readonly light: THREE.Color;
  private readonly resources: Array<{ dispose: () => void }> = [];
  private readonly batches = new Map<THREE.Mesh | THREE.BufferGeometry, Batch>();
  private readonly torches: Torch[] = [];
  private readonly marker: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private readonly sparks: THREE.Points;
  private readonly spells: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>[] = [];
  private readonly key?: THREE.Group;
  private readonly magicTarget?: THREE.Group;
  private readonly magicBase: THREE.Vector3;
  private kind?: 'fire' | 'ripples' | 'souls';
  private castAt = -Infinity;
  private pull?: { started: number; start: THREE.Vector3; target: THREE.Vector3 };
  private embers?: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private focus: Point;

  constructor(level: Level, stage: SceneStage, sceneId: number) {
    const style = themes[level.theme];
    this.focus = level.focus;
    this.magicBase = new THREE.Vector3(level.focus.x + 1.12, .07, level.focus.z + .45);
    this.background = new THREE.Color(style.background);
    this.light = new THREE.Color(style.light);
    this.shape(box, 0, -.55, 0, level.width, 1.1, level.depth, style.outdoors ? style.floor : 0x303b37);
    for (const tile of level.tiles) this.tile(tile, level, style);
    if (stage.level === 'cell') this.model('chest', -5.7, 0, -.8, .67, .67, .67, .24);

    if (level.theme === 'yard') this.ballista(-4.4, -2.4);
    if ([12, 21, 25, 35].includes(sceneId)) this.shape(box, level.focus.x, .084, level.focus.z + .64, .51, .10, .73, 0xaa7349, .55);
    if (sceneId === 2) {
      this.key = propModel('key').clone();
      this.key.position.set(level.focus.x, .15, level.focus.z);
      this.key.scale.setScalar(.9);
      this.object.add(this.key);
    }
    if ([9, 19, 20].includes(sceneId)) {
      this.magicTarget = propModel('crate').clone();
      this.magicTarget.position.copy(this.magicBase);
      this.magicTarget.scale.setScalar(.62);
      if (sceneId === 19) this.scorchCrate();
      this.object.add(this.magicTarget);
    }
    if (sceneId === 43) this.shape(cylinder, level.focus.x, .082, level.focus.z, .19, .028, .19, 0xa58954);
    if (stage.effect === 'summon') this.summoning(level.focus);
    if (stage.effect === 'ripples' || stage.effect === 'loop') this.spell('ripples', level.focus);
    if (stage.effect === 'fire') this.spell('fire', level.focus);
    if (stage.effect === 'souls') this.spell('souls', level.theme === 'keep' ? { x: 2, z: -4 } : level.focus);

    this.marker = this.ring(.52, .59, 0xe9c176, level.focus);
    this.marker.visible = Boolean(stage.encounter && stage.encounter.kind !== 'spell');
    const positions = new Float32Array(42 * 3);
    for (let i = 0; i < positions.length; i += 3) {
      const seed = i / 3;
      positions[i] = Math.sin(seed * 18.5) * level.width * .43;
      positions[i + 1] = .6 + (seed % 13) * .29;
      positions[i + 2] = Math.cos(seed * 17.1) * level.depth * .43;
    }
    const dust = new THREE.BufferGeometry();
    dust.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const dustMaterial = new THREE.PointsMaterial({ color: style.outdoors ? 0xdac19c : 0xddab6d, size: .040, transparent: true, opacity: .45, depthWrite: false });
    this.sparks = new THREE.Points(dust, dustMaterial);
    this.resources.push(dust, dustMaterial);
    this.object.add(this.sparks);
    for (const { geometry, material, instances } of this.batches.values()) {
      const mesh = new THREE.InstancedMesh(geometry, material, instances.length);
      instances.forEach((instance, i) => {
        mesh.setMatrixAt(i, instance.matrix);
        mesh.setColorAt(i, instance.color);
      });
      this.resources.push(mesh);
      this.object.add(mesh);
    }
    this.batches.clear();
  }

  private instance(key: THREE.Mesh | THREE.BufferGeometry, geometry: THREE.BufferGeometry, material: THREE.Material | THREE.Material[], transform: THREE.Matrix4, color: number): void {
    let batch = this.batches.get(key);
    if (!batch) {
      batch = { geometry, material, instances: [] };
      this.batches.set(key, batch);
    }
    batch.instances.push({ matrix: transform, color: new THREE.Color(color) });
  }

  private model(name: Prop, x: number, y: number, z: number, sx = 1, sy = sx, sz = sx, angle = 0, color = 0xffffff): void {
    const model = propModel(name);
    model.updateMatrixWorld(true);
    const transform = matrix(x, y, z, sx, sy, sz, angle);
    model.traverse((part) => {
      if (part instanceof THREE.Mesh) this.instance(part, part.geometry, part.material, transform.clone().multiply(part.matrixWorld), color);
    });
  }

  private shape(geometry: THREE.BufferGeometry, x: number, y: number, z: number, sx: number, sy: number, sz: number, color: number, angle = 0): void {
    this.instance(geometry, geometry, simple, matrix(x, y, z, sx, sy, sz, angle), color);
  }

  private tile(tile: Tile, level: Level, style: typeof themes[Theme]): void {
    const { x, z, row, col, piece } = tile;
    const seed = Math.abs(Math.sin(row * 127.1 + col * 61.78));
    const varied = new THREE.Color(style.floor).multiplyScalar(.83 + seed * .27).getHex();
    if (style.outdoors) {
      this.shape(box, x, -.031 + seed * .025, z, tileSize, .09, tileSize, varied);
      if (seed > .4 && piece === '.') this.shape(rock, x + .51, .05, z + .63, .23, .09, .15, varied, seed * 5);
    } else this.model('floor', x, 0, z, 1, 1, 1, Math.floor(seed * 4) * Math.PI / 2, varied);

    if (piece === '#' || piece === 'a' || (piece === 'g' && row === 0) || (piece === 't' && row === 0) || piece === 'f' || (piece === 'c' && row === 0)) {
      const edge = row === level.depth / tileSize - 1 || col === level.width / tileSize - 1;
      const side = (col === 0 || col === level.width / tileSize - 1) && row > 0 && row < level.depth / tileSize - 1;
      const angle = side ? Math.PI / 2 : 0;
      const asset = piece === 'a' ? 'arch' : piece === 'g' ? 'grate' : 'wall';
      const height = edge ? .21 : style.outdoors ? .72 : 1.02;
      this.model(asset, x, 0, z, .5, height, 1, angle, style.wall);
      if (piece === 'f') this.model('banner', x, 2.2, z + .55, .74);
      if (piece === 't') this.torch(x, 2.18, z + .49, true);
      return;
    }

    if (piece === 't') this.torch(x, 1.12, z, false);
    if (piece === 'b') this.model('barrel', x, 0, z, .68);
    if (piece === 'd') this.model('bed', x, 0, z, .58, .58, .58, Math.PI / 2);
    if (piece === 's') this.model('bookshelf', x, 0, z, .85, 1.05, .85, col < 3 ? Math.PI / 2 : -Math.PI / 2);
    if (piece === 'u') this.model('table', x, 0, z, .83);
    if (piece === 'r' && !style.outdoors) this.model('crate', x, 0, z, .67);
    if (piece === 'r' && style.outdoors) this.shape(rock, x, .24, z, .73, .6, .52, stone, seed * 3);
    if (piece === 'c') this.model('column', x, 0, z, 1, 2.7, 1, 0, style.wall);
    if (piece === '^') this.tree(x, z, seed, level.theme);
    if (piece === 'H') this.house(x, z, seed);
    if (piece === 'w') this.well(x, z);
    if (piece === 'v') this.vat(x, z);
    if (piece === 'g') {
      this.shape(box, x, .53, z, .65, .95, .28, 0x6d7d78, seed * 2);
      this.shape(rock, x, .99, z, .35, .22, .17, 0x6d7d78, seed * 2);
    }
    if (piece === '!' && ['dungeon', 'library'].includes(level.theme)) this.model('candle', x - .58, .04, z - .43, .45);
  }

  private torch(x: number, y: number, z: number, mounted: boolean): void {
    this.model('torch', x, y, z, .77);
    if (!mounted) this.shape(box, x, .52, z + .06, .18, 1.07, .18, wood);
    const geometry = new THREE.IcosahedronGeometry(1, 1);
    const material = new THREE.MeshBasicMaterial({ color: 0xffb85e });
    const flame = new THREE.Mesh(geometry, material);
    flame.position.set(x, y + .43, z + .36);
    const light = this.torches.length < 4 ? new THREE.PointLight(0xffad61, 25, 8.5, 2) : undefined;
    if (light) {
      light.position.copy(flame.position).add(new THREE.Vector3(0, .15, .19));
      this.object.add(light);
    }
    this.object.add(flame);
    this.resources.push(geometry, material);
    this.torches.push({ flame, light, seed: x + z });
  }

  private tree(x: number, z: number, seed: number, theme: Theme): void {
    if (theme === 'wilds' || theme === 'battlefield') {
      this.shape(rock, x, .32 + seed * .34, z, .62 + seed * .35, .51 + seed, .67, 0x666660, seed * 4);
      return;
    }
    const height = 1.65 + seed * 1.85;
    this.shape(cylinder, x, height * .34, z, .15, height * .67, .14, 0x593927);
    this.shape(cone, x, height * .77, z, .86 + seed * .42, height * .75, .83, 0x415542, seed * 5);
    this.shape(cone, x, height * 1.08, z, .67 + seed * .24, height * .62, .66, 0x576745, seed * 5 + .4);
  }

  private house(x: number, z: number, seed: number): void {
    this.shape(box, x, .79, z, 1.72, 1.57, 1.7, 0xc2a880);
    for (const side of [-1, 1]) {
      this.shape(box, x + side * .75, .9, z + .861, .16, 1.77, .13, wood);
      const roof = this.shapeRoof(x + side * .46, 1.91, z, side * -.51);
      this.instance(box, box, simple, roof, seed > .5 ? 0x8f5743 : 0x606a54);
    }
    this.shape(box, x, .36, z + .868, .45, .72, .08, wood);
    this.shape(box, x + .47, .91, z + .873, .25, .25, .08, 0xe2a458);
    this.shape(box, x - .53, 2.04, z - .41, .26, .72, .28, stone);
  }

  private shapeRoof(x: number, y: number, z: number, angle: number): THREE.Matrix4 {
    return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, angle)), new THREE.Vector3(1.12, .17, 1.94));
  }

  private well(x: number, z: number): void {
    this.shape(cylinder, x, .34, z, .66, .69, .66, stone);
    this.shape(cylinder, x, .70, z, .56, .015, .56, 0x264747);
    this.shape(box, x - .54, .92, z, .09, 1.83, .09, wood);
    this.shape(box, x + .54, .92, z, .09, 1.83, .09, wood);
    this.shape(box, x, 1.76, z, 1.25, .13, .4, wood);
  }

  private vat(x: number, z: number): void {
    this.shape(cylinder, x, .52, z, .79, 1.04, .79, 0x424c49);
    this.shape(cylinder, x, 1.048, z, .73, .03, .73, 0x66a98c);
    const light = new THREE.PointLight(0x76e3b5, 14, 6);
    light.position.set(x, 1.23, z);
    this.object.add(light);
  }

  private ballista(x: number, z: number): void {
    this.shape(box, x, .22, z, 2.05, .24, .48, wood);
    this.shape(box, x, .49, z, .35, .36, 1.3, wood);
    this.shape(box, x, .78, z, .24, .23, 2.5, wood, .08);
    this.shape(box, x - .53, .86, z - .57, 1.23, .13, .21, wood, .42);
    this.shape(box, x + .58, .86, z - .57, 1.23, .13, .21, wood, -.42);
    this.shape(box, x, .91, z - .36, 2.12, .025, .025, iron);
  }

  private ring(inner: number, outer: number, color: number, point: Point, y = .063): THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial> {
    const geometry = new THREE.RingGeometry(inner, outer, 48);
    const material = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .72, depthWrite: false, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(geometry, material);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(point.x, y, point.z);
    this.object.add(ring);
    this.resources.push(geometry, material);
    return ring;
  }

  private summoning({ x, z }: Point): void {
    this.ring(1.83, 1.90, 0xa995ee, { x, z });
    this.ring(1.51, 1.55, 0x8b78d1, { x, z });
    for (let i = 0; i < 8; i++) {
      const angle = i * Math.PI / 4;
      this.shape(box, x + 1.66 * Math.sin(angle), .065, z + 1.66 * Math.cos(angle), .13, .024, .19, 0xc4afea, angle);
    }
    this.spell('ripples', { x, z });
  }

  private scorchCrate(): void {
    this.magicTarget?.traverse((part) => {
      if (part instanceof THREE.Mesh && part.material instanceof THREE.MeshStandardMaterial) {
        const material = part.material.clone();
        material.color.setHex(0x493428);
        part.material = material;
        this.resources.push(material);
      }
    });
    this.magicTarget?.scale.set(.56, .41, .57);
  }

  spell(kind: 'fire' | 'ripples' | 'souls', point: Point, now?: number): void {
    for (const ring of this.spells) {
      ring.removeFromParent();
      ring.geometry.dispose();
      ring.material.dispose();
      this.resources.splice(this.resources.indexOf(ring.geometry), 1);
      this.resources.splice(this.resources.indexOf(ring.material), 1);
    }
    this.spells.length = 0;
    this.kind = kind;
    this.castAt = now ?? -Infinity;
    const color = kind === 'fire' ? 0xff9857 : kind === 'souls' ? 0x86e4b5 : 0x85d9f4;
    if (this.magicTarget) point = this.magicBase;
    for (let i = 0; i < 3; i++) this.spells.push(this.ring(.85, .94, color, point, .13 + i * .4));
    if (kind === 'fire' || kind === 'souls') {
      const values = new Float32Array(56 * 3);
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(values, 3));
      const material = new THREE.PointsMaterial({ color, size: kind === 'fire' ? .095 : .075, transparent: true, opacity: .64, depthWrite: false, blending: THREE.AdditiveBlending });
      this.embers = new THREE.Points(geometry, material);
      this.embers.frustumCulled = false;
      this.embers.position.set(point.x, this.magicTarget || kind === 'fire' ? .27 : 1.01, point.z);
      this.resources.push(geometry, material);
      this.object.add(this.embers);
    }
  }

  pullKey(target: THREE.Vector3, now: number): void {
    if (!this.key) return;
    this.pull = { started: now, start: this.key.position.clone(), target };
    this.spell('ripples', this.key.position, now);
  }

  update(time: number, reducedMotion: boolean, marker: boolean, near: boolean, danger: boolean): void {
    this.marker.visible = marker;
    this.marker.material.color.setHex(danger ? 0xea8159 : near ? 0xf6d58a : 0xc3a16b);
    this.marker.material.opacity = near ? .84 : .58;
    this.marker.scale.setScalar(danger ? 1.5 : 1);
    this.marker.position.set(this.focus.x, .067, this.focus.z);
    this.sparks.position.y = reducedMotion ? 0 : Math.sin(time * .34) * .3;
    this.sparks.rotation.y = reducedMotion ? 0 : time * .014;
    for (const { flame, light, seed } of this.torches) {
      const flicker = reducedMotion ? 0 : Math.sin(time * 9 + seed) * .1 + Math.sin(time * 21 + seed) * .06;
      flame.scale.set(.10 + flicker * .09, .24 + flicker * .22, .105);
      if (light) light.intensity = 27 + flicker * 26;
    }
    this.spells.forEach((ring, i) => {
      const phase = reducedMotion ? .35 + i * .21 : (time * .63 + i / 3) % 1;
      ring.scale.setScalar(.3 + phase * 1.7);
      ring.material.opacity = (1 - phase) * .62;
    });
    if (this.embers) {
      const positions = this.embers.geometry.getAttribute('position');
      for (let i = 0; i < positions.count; i++) {
        const phase = (i / positions.count + (reducedMotion ? .14 : time * (.64 + i % 4 * .12))) % 1;
        const spread = .13 + phase * .49;
        positions.setXYZ(i, Math.sin(i * 7.3 + phase) * spread, phase * (this.kind === 'fire' ? 1.7 : 2.6), Math.cos(i * 3.7 + phase) * spread);
      }
      positions.needsUpdate = true;
    }
    if (this.magicTarget && this.kind === 'ripples') {
      const lift = Math.min(1, (time - this.castAt) * 2.6);
      this.magicTarget.position.set(this.magicBase.x + lift * .64, this.magicBase.y + lift * (1.1 + (reducedMotion ? 0 : Math.sin(time * 3) * .17)), this.magicBase.z);
      this.magicTarget.rotation.set(lift * .26, reducedMotion ? .4 : time * .57, lift * -.25);
    }
    if (this.key) {
      this.key.rotation.y = reducedMotion ? .5 : time * .9;
      if (this.pull) {
        const fraction = Math.min(1, (time - this.pull.started) * 2.35);
        this.key.position.lerpVectors(this.pull.start, this.pull.target, fraction);
        this.key.position.y += Math.sin(fraction * Math.PI) * .85;
        if (fraction === 1) { this.key.removeFromParent(); this.pull = undefined; }
      }
    }
  }

  setFocus(focus: Point): void { this.focus = focus; }
  collectKey(): void { this.key?.removeFromParent(); }

  dispose(): void {
    this.object.removeFromParent();
    this.resources.forEach((resource) => resource.dispose());
  }
}
