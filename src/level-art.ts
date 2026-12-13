import * as THREE from 'three';
import type { Level, Point, Theme, Tile } from './levels';
import { tileSize } from './levels';
import { propModel, type Prop } from './models';
import type { CounterweightPuzzle, SceneStage } from './scene-stage';
import type { EnemyAttack } from './combat';
import { landscape } from './landscape';

const wood = 0x745339;
const iron = 0x465054;
const stone = 0x4a5652;
const warmSealColor = new THREE.Color(0xffc479);
const themes: Record<Theme, { background: number; floor: number; wall: number; light: number; outdoors?: boolean }> = {
  dungeon: { background: 0x172a2b, floor: 0x9baca8, wall: 0x8aaba8, light: 0x9dc8d3 },
  library: { background: 0x302722, floor: 0xc4a487, wall: 0xb8a694, light: 0xdab293 },
  yard: { background: 0x293d30, floor: 0x576645, wall: 0xabb48b, light: 0xe4cf9e, outdoors: true },
  temple: { background: 0x323045, floor: 0x9d93a7, wall: 0x9b91ac, light: 0xc6b6ed },
  school: { background: 0x252f42, floor: 0x9aaac5, wall: 0xa1aeca, light: 0xbdd2ff },
  castle: { background: 0x293440, floor: 0xaeadbd, wall: 0xaab2c4, light: 0xb8cbdb },
  tower: { background: 0x56647d, floor: 0xa4a5bc, wall: 0xa4a5bc, light: 0xddd5ff, outdoors: true },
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
const wheel = new THREE.TorusGeometry(.29, .068, 6, 12).rotateY(Math.PI / 2);
const simple = new THREE.MeshLambertMaterial();
const axis = new THREE.Vector3(0, 1, 0);

function matrix(x: number, y: number, z: number, sx: number, sy: number, sz: number, angle: number): THREE.Matrix4 {
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(axis, angle), new THREE.Vector3(sx, sy, sz));
}

interface Torch { flame: THREE.Mesh; light?: THREE.PointLight; seed: number; size: number }
interface Gate { opening: Point; door: THREE.Group; light: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> }
interface SpellBolt { root: THREE.Group; light: THREE.MeshBasicMaterial; trail: THREE.MeshBasicMaterial }
interface FallingStone { block: THREE.Mesh; start: THREE.Vector3; rest: THREE.Vector3; turn: number; delay: number }
interface Spectator { body: THREE.Group; hand: THREE.Group; seed: number; angle: number }
let glowTexture: THREE.CanvasTexture | undefined;

function firelightTexture(): THREE.CanvasTexture {
  if (glowTexture) return glowTexture;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const drawing = canvas.getContext('2d')!;
  const gradient = drawing.createRadialGradient(32, 32, 2, 32, 32, 31);
  gradient.addColorStop(0, 'rgba(255,223,150,.72)');
  gradient.addColorStop(.28, 'rgba(255,169,74,.28)');
  gradient.addColorStop(1, 'rgba(255,131,44,0)');
  drawing.fillStyle = gradient;
  drawing.fillRect(0, 0, 64, 64);
  glowTexture = new THREE.CanvasTexture(canvas);
  glowTexture.colorSpace = THREE.SRGBColorSpace;
  return glowTexture;
}

export class LevelArt {
  readonly object = new THREE.Group();
  readonly background: THREE.Color;
  readonly light: THREE.Color;
  readonly outdoors: boolean;
  private readonly resources: Array<{ dispose: () => void }> = [];
  private readonly batches = new Map<THREE.Mesh | THREE.BufferGeometry, Batch>();
  private readonly torches: Torch[] = [];
  private readonly marker: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private readonly destination: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private readonly sparks: THREE.Points;
  private windowDust?: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private readonly spells: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>[] = [];
  private readonly exits: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>[] = [];
  private readonly pennants: THREE.Mesh[] = [];
  private readonly spectators: Spectator[] = [];
  private arenaBell?: THREE.Group;
  private verdictTime = 0;
  private readonly keepBanners: THREE.PlaneGeometry[] = [];
  private readonly groundMist: THREE.ShaderMaterial[] = [];
  private readonly chimneyPuffs: { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; x: number; z: number; phase: number }[] = [];
  private journalCover?: THREE.Group;
  private readonly key?: THREE.Group;
  private readonly keyStart?: THREE.Vector3;
  private readonly cookie?: THREE.Group;
  private readonly map?: { sheet: THREE.Group; floor: THREE.Vector3 };
  private keyHeld = false;
  private cellGate?: Gate;
  private readonly castleDoors: { opening: Point; hinge: THREE.Group }[] = [];
  private counterweight?: {
    gate: Gate; stone: THREE.Group; plate: THREE.Group;
    seal: THREE.Group; sealGlow: THREE.MeshBasicMaterial;
    rune: THREE.MeshLambertMaterial; inlay: THREE.MeshLambertMaterial;
  };
  private trolleyArt?: { root: THREE.Group; handle: THREE.Group; wheels: THREE.Group[]; x: number; z: number };
  private readonly magicTarget?: THREE.Group;
  private readonly magicBase: THREE.Vector3;
  private crateScorched = false;
  private readonly spellBolt?: SpellBolt;
  private readonly ward?: { rings: THREE.Group; glow: THREE.MeshBasicMaterial };
  private rubble?: {
    pillars: readonly Point[]; stones: FallingStone[];
    dust: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  };
  private kind?: 'fire' | 'ripples' | 'souls';
  private castAt = -Infinity;
  private castUntil = Infinity;
  private embers?: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private focus: Point;

  constructor(level: Level, stage: SceneStage, sceneId: number) {
    const style = themes[level.theme];
    this.outdoors = Boolean(style.outdoors);
    this.focus = level.focus;
    this.magicBase = new THREE.Vector3(level.focus.x + 1.12, .07, level.focus.z + .45);
    this.background = new THREE.Color(sceneId === 48 ? 0x927780 : sceneId === 40 ? 0x657189 : sceneId === 22 ? 0x655155 : style.background);
    this.light = new THREE.Color(sceneId === 48 ? 0xdac6f0 : sceneId === 40 ? 0xbecbe8 : sceneId === 22 ? 0xffd9a4 : style.light);
    if (style.outdoors) {
      for (const layer of landscape(level, sceneId)) {
        this.object.add(layer);
        this.resources.push(layer.geometry, layer.material);
        if (layer instanceof THREE.InstancedMesh) this.resources.push(layer);
      }
    }
    if (!style.outdoors || level.theme === 'tower') this.shape(box, 0, -.55, 0, level.width, 1.1, level.depth, 0x303b37);
    if (level.theme === 'tower') this.shape(box, 0, -2.46, 0, level.width - .52, 3.7, level.depth - .52, 0x44474d);
    for (const tile of level.tiles) {
      const divider = stage.level === 'corridors' && tile.x === 0 && (tile.row === 1 || tile.row === 2);
      const cellGate = stage.level === 'cell' && tile.piece === 'a' && tile.row === 0;
      const forkArch = stage.counterweight && tile.piece === 'a' && tile.row === 0;
      if (sceneId === 10 && tile.piece === 'a' && tile.x !== 0) {
        this.tile({ ...tile, piece: '.' }, level, style, false);
        this.buildCastleDoor(tile);
      } else if (sceneId === 35 && tile.piece === 'a') {
        this.buildGateFrame(tile);
      } else if (sceneId === 48 && tile.piece === 'a') {
        this.waystone(tile.x - 1.02, tile.z + .33);
      } else if (stage.level === 'temple-trail' && tile.piece === 'a' && tile.row === 0) {
        this.tile({ ...tile, piece: '.' }, level, style, false);
      } else if (stage.level === 'throne-hall' && tile.piece === 'c' && tile.row > 0) {
        this.tile({ ...tile, piece: '.' }, level, style, false);
      } else if (stage.level === 'arena' && tile.piece === '#' && Math.abs(tile.x) >= 4 && Math.abs(tile.x) <= 8 && Math.abs(tile.z) < 5) {
        this.tile({ ...tile, piece: '.' }, level, style, false);
      } else if (cellGate || forkArch) {
        this.tile({ ...tile, piece: '.' }, level, style, false);
        if (cellGate) this.cellGate = this.buildGate(tile);
        else if (tile.x !== stage.counterweight?.gate.x) {
          this.buildGateFrame(tile);
          this.torch(tile.x + .79, 1.73, tile.z + .41, true);
        }
      } else this.tile(tile, level, style, divider);
    }
    if (stage.counterweight) this.buildCounterweight(stage.counterweight);
    if (stage.level === 'cell') {
      this.model('chest', -5.7, 0, -.8, .67, .67, .67, .24);
      this.windowLight();
    }

    if (stage.level === 'yard') this.ballista(-4.4, -2.4);
    if (stage.level === 'temple-trail') this.templeGate(0, -6);
    if (stage.level === 'temple') this.templeInlay(level.focus);
    if (stage.level === 'guild-tower') this.canopy(0, -4.8);
    if (stage.level === 'arena') this.arena(level.focus);
    if (stage.level === 'village') this.villageEntrance(0, 2.45);
    if (sceneId === 40) {
      this.addGroundMist(level);
      this.torch(-3.18, .72, -3.11, false);
      this.torch(3.06, .72, -4.64, false);
    }
    if (level.theme === 'keep') this.hangKeepBanners(-level.depth / 2 + 1.67);
    if (stage.level === 'throne-hall') this.prepareRubble(level.tiles.filter((tile) => tile.piece === 'c' && tile.row > 0));
    if (level.theme === 'library') {
      this.trolley(-2.45, .78);
      if (sceneId === 23) this.animateTrolley(1, 1);
    }
    if (stage.level === 'dead-end') this.tallyMarks(-2, -5.44);
    if (sceneId === 25) this.openJournal(1);
    if (sceneId === 44) this.openBook(level.focus.x, .088, level.focus.z + .72);
    if ([21, 35].includes(sceneId)) this.map = this.parchment(level.focus.x, .075, level.focus.z + .58);
    if (sceneId === 35) {
      this.torch(-2.85, .85, -5.44, false);
      this.torch(-1.16, .85, -5.44, false);
      this.waystone(7.22, 3.06);
      this.shape(box, 7.16, .82, 3.25, .35, .08, .16, 0x8c4138, .24);
    }
    if (sceneId === 48) {
      this.campfire(level.focus.x - 1.04, level.focus.z + .48);
      this.torch(-1.03, .85, -4.95, false);
      this.torch(-3.17, .85, -6.21, false);
    }
    if (sceneId === 2) {
      this.key = propModel('key').clone();
      this.key.position.set(level.focus.x, .15, level.focus.z);
      this.keyStart = this.key.position.clone();
      this.key.scale.setScalar(.78);
      this.object.add(this.key);
    }
    if ([9, 19, 20].includes(sceneId)) {
      this.magicTarget = propModel('crate').clone();
      this.magicTarget.position.copy(this.magicBase);
      this.magicTarget.scale.setScalar(.62);
      if (sceneId === 19) this.scorchCrate();
      this.object.add(this.magicTarget);
    }
    if (stage.encounter?.kind === 'spell' || stage.counterweight) this.spellBolt = this.buildSpellBolt();
    if (stage.encounter?.kind === 'duel' && stage.encounter.warded) {
      const rings = new THREE.Group();
      const arc = new THREE.TorusGeometry(1.14, .023, 6, 36, Math.PI * .72);
      const glow = new THREE.MeshBasicMaterial({ color: 0x8aead1, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
      for (let i = 0; i < 3; i++) {
        const ring = new THREE.Mesh(arc, glow);
        ring.rotation.set(Math.PI / 2, 0, i * 2.094);
        ring.position.y = i === 1 ? 1.05 : .68;
        rings.add(ring);
      }
      rings.visible = false;
      this.object.add(rings);
      this.resources.push(arc, glow);
      this.ward = { rings, glow };
    }
    if (sceneId === 43) this.cookie = this.buildCookie();
    if (stage.effect === 'summon') this.summoning(level.focus);
    if (stage.effect === 'ripples' || stage.effect === 'loop') this.spell('ripples', level.focus);
    if (stage.effect === 'fire') this.spell('fire', level.focus);
    if (stage.effect === 'souls') this.spell('souls', level.theme === 'keep' ? { x: 2, z: -4 } : level.focus);

    this.marker = this.ring(.52, .59, 0xe9c176, level.focus);
    this.marker.visible = Boolean(stage.encounter && stage.encounter.kind !== 'spell');
    this.destination = this.ring(.18, .23, 0xf0dfb1, level.spawn);
    this.destination.visible = false;
    for (const exit of stage.exits ?? []) this.exits.push(this.ring(.54, .63, 0xf1c77b, exit.point));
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

  private tile(tile: Tile, level: Level, style: typeof themes[Theme], cutaway: boolean): void {
    const { x, z, row, col, piece } = tile;
    const seed = Math.abs(Math.sin(row * 127.1 + col * 61.78));
    const varied = new THREE.Color(style.floor).multiplyScalar(.83 + seed * .27).getHex();
    const foreground = row === level.depth / tileSize - 1 || col === level.width / tileSize - 1;
    if (style.outdoors && level.theme !== 'tower') {
      if (seed > .4 && piece === '.') this.shape(rock, x + .51, .05, z + .63, .23, .09, .15, varied, seed * 5);
    } else this.model('floor', x, 0, z, 1, 1, 1, Math.floor(seed * 4) * Math.PI / 2, varied);

    if (level.theme === 'school' && piece === 'a') {
      this.buildGateFrame(tile, true);
      return;
    }
    if (piece === '#' || piece === 'a' || (piece === 'g' && row === 0) || (piece === 't' && row === 0) || piece === 'f' || (piece === 'c' && row === 0)) {
      const side = (col === 0 || col === level.width / tileSize - 1) && row > 0 && row < level.depth / tileSize - 1;
      const angle = side ? Math.PI / 2 : 0;
      const asset = piece === 'a' ? 'arch' : piece === 'g' ? 'grate' : 'wall';
      const height = cutaway ? .32 : level.theme === 'tower' ? .36 : foreground ? .21 : style.outdoors ? .72 : 1.02;
      this.model(asset, x, 0, z, .5, height, 1, angle, style.wall);
      if (piece === 'f') this.model('banner', x, 2.2, z + .55, .74);
      if (piece === 't') this.torch(x, 2.18, z + .49, true);
      return;
    }

    if (piece === 't') this.torch(x, 1.12, z, false);
    if (piece === 'b') this.model('barrel', x, 0, z, .68);
    if (piece === 'd') this.model('bed', x, 0, z, .58, .58, .58, Math.PI / 2);
    if (piece === 's') this.bookshelf(x, z, row === 0 ? 0 : col < 3 ? Math.PI / 2 : -Math.PI / 2, style.wall);
    if (piece === 'u') this.model('table', x, 0, z, .83);
    if (piece === 'j') this.journalTable(x, z);
    if (piece === 'r' && !style.outdoors) this.model('crate', x, 0, z, .67);
    if (piece === 'r' && style.outdoors) this.shape(rock, x, .24, z, .73, .6, .52, stone, seed * 3);
    if (piece === 'c') this.model('column', x, 0, z, 1, 2.7, 1, 0, style.wall);
    if (piece === '^') this.tree(x, z, seed, level.theme, foreground);
    if (piece === 'H') this.house(x, z, seed);
    if (piece === 'm') this.market(x, z);
    if (piece === 'w') this.well(x, z);
    if (piece === 'v') this.vat(x, z);
    if (piece === 'o') this.burialSlab(x, z, seed);
    if (piece === 'g') {
      this.shape(box, x, .53, z, .65, .95, .28, 0x6d7d78, seed * 2);
      this.shape(rock, x, .99, z, .35, .22, .17, 0x6d7d78, seed * 2);
    }
    if (piece === '!' && ['dungeon', 'library'].includes(level.theme)) this.model('candle', x - .58, .04, z - .43, .45);
  }

  private torch(x: number, y: number, z: number, mounted: boolean): void {
    this.model('torch', x, y, z, .77);
    if (!mounted) this.shape(box, x, .52, z + .06, .18, 1.07, .18, wood);
    this.addFlame(x, y + .43, z + .36, 1);
  }

  private campfire(x: number, z: number): void {
    for (let i = 0; i < 8; i++) {
      const angle = i * Math.PI / 4;
      this.shape(rock, x + Math.cos(angle) * .49, .11, z + Math.sin(angle) * .49, .19, .15, .16, 0x695f65, angle);
    }
    for (const angle of [-.70, .65, 1.93]) this.shape(box, x, .115, z, .13, .15, .65, 0x624635, angle);
    this.addFlame(x, .38, z, 1.65);
    this.addEmbers(x, .32, z, 0xf8a957, .052, 22);
  }

  private addGroundMist(level: Level): void {
    const geometry = new THREE.PlaneGeometry(level.width * 1.9, level.depth * 1.75);
    geometry.rotateX(-Math.PI / 2);
    this.resources.push(geometry);
    for (const [index, height] of [.22, .51].entries()) {
      const material = new THREE.ShaderMaterial({
        uniforms: { clock: { value: 0 }, phase: { value: index * 1.74 }, vapor: { value: new THREE.Color(0xadbddb) } },
        vertexShader: `varying vec2 ground;
          void main() { ground = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
        fragmentShader: `uniform float clock;
          uniform float phase;
          uniform vec3 vapor;
          varying vec2 ground;
          void main() {
            vec2 p = ground + vec2(clock * .018, 0.);
            float rolling = sin(11. * p.x + sin(p.y * 21. + phase) * .9 + phase);
            float strands = sin(30. * p.x + p.y * 51. + phase) * .28;
            float edge = smoothstep(.0, .17, ground.x) * (1. - smoothstep(.84, 1., ground.x))
              * smoothstep(.0, .16, ground.y) * (1. - smoothstep(.78, 1., ground.y));
            float density = smoothstep(-.82, 1.14, rolling + strands) * edge;
            gl_FragColor = vec4(vapor, density * .19);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
        transparent: true, depthWrite: false,
      });
      const layer = new THREE.Mesh(geometry, material);
      layer.position.set(0, height, -2.4);
      this.object.add(layer);
      this.groundMist.push(material);
      this.resources.push(material);
    }
  }

  private waystone(x: number, z: number): void {
    this.shape(rock, x, .12, z, .57, .22, .42, 0x69606a, -.23);
    this.shape(rock, x, .41, z + .035, .33, .49, .25, 0x5f5665, .27);
    this.shape(rock, x + .07, .77, z, .22, .22, .23, 0x827276, .61);
    this.shape(box, x - .018, .51, z + .234, .18, .025, .017, 0xc39876, -.25);
  }

  private addFlame(x: number, y: number, z: number, size: number): void {
    const geometry = new THREE.IcosahedronGeometry(1, 1);
    const material = new THREE.MeshBasicMaterial({ color: 0xffb85e });
    const flame = new THREE.Mesh(geometry, material);
    flame.position.set(x, y, z);
    const light = this.torches.length < 4 ? new THREE.PointLight(0xffad61, 25, 8.5, 2) : undefined;
    if (light) {
      light.position.copy(flame.position).add(new THREE.Vector3(0, .15, .19));
      this.object.add(light);
    }
    const glowMaterial = new THREE.SpriteMaterial({ map: firelightTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .67 });
    const glow = new THREE.Sprite(glowMaterial);
    glow.position.copy(flame.position);
    glow.scale.set(1.72 * size, 1.72 * size, 1);
    this.object.add(glow);
    this.object.add(flame);
    this.resources.push(geometry, material, glowMaterial);
    this.torches.push({ flame, light, seed: x + z, size });
  }

  private windowLight(): void {
    const material = new THREE.ShaderMaterial({
      uniforms: { tint: { value: new THREE.Color(0x93c6ec) }, groundMask: { value: 0 } },
      vertexShader: `varying vec2 lightUV;
        void main() {
          lightUV = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        }`,
      fragmentShader: `uniform vec3 tint;
        uniform float groundMask;
        varying vec2 lightUV;
        void main() {
          float u = lightUV.x;
          float v = lightUV.y;
          float bars = .36 + .64 * smoothstep(.31, .63, .5 + .5 * cos((u + v * .082) * 32.));
          float beam = pow(max(0., 1. - abs(u * 2. - 1.)), 1.35);
          beam *= smoothstep(.02, .36, v) * (1. - smoothstep(.65, 1., v));
          float litPatch = 1. - smoothstep(.15, .49, length((lightUV - .5) * vec2(1., .85)));
          gl_FragColor = vec4(tint, bars * mix(beam * .15, litPatch * .26, groundMask));
          #include <colorspace_fragment>
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    this.resources.push(material);
    for (const y of [1.35, 1.70, 2.03]) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute([
        -4.42, y, -5.58, -3.58, y, -5.58,
        -4.51, .10, -1.84, -2.20, .10, -1.84,
      ], 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2));
      geometry.setIndex([0, 1, 2, 1, 3, 2]);
      this.object.add(new THREE.Mesh(geometry, material));
      this.resources.push(geometry);
    }
    const patch = material.clone();
    patch.uniforms.groundMask.value = 1;
    const floorGeometry = new THREE.PlaneGeometry(2.95, 4.1);
    const floorLight = new THREE.Mesh(floorGeometry, patch);
    floorLight.rotation.set(-Math.PI / 2, 0, .15);
    floorLight.position.set(-3.43, .071, -3.35);
    this.object.add(floorLight);
    this.resources.push(patch, floorGeometry);

    const dust = new THREE.BufferGeometry();
    dust.setAttribute('position', new THREE.BufferAttribute(new Float32Array(21 * 3), 3));
    const motes = new THREE.PointsMaterial({ color: 0xc3dcf2, size: .045, opacity: .55, transparent: true, depthWrite: false });
    this.windowDust = new THREE.Points(dust, motes);
    this.windowDust.frustumCulled = false;
    this.object.add(this.windowDust);
    this.resources.push(dust, motes);
  }

  private updateWindowDust(time: number): void {
    if (!this.windowDust) return;
    const points = this.windowDust.geometry.getAttribute('position');
    for (let i = 0; i < points.count; i++) {
      const depth = (i * .137 + time * (.046 + i % 4 * .011)) % 1;
      const sway = Math.sin(i * 8.3 + time * .55) * (.23 + depth * .52);
      points.setXYZ(i, -4 + depth * .58 + sway, 1.75 - depth * 1.51 + Math.cos(i * 4.3 + time) * .15, -5.42 + depth * 3.42);
    }
    points.needsUpdate = true;
  }

  private tree(x: number, z: number, seed: number, theme: Theme, foreground: boolean): void {
    if (theme === 'wilds' || theme === 'battlefield') {
      this.shape(rock, x, .32 + seed * .34, z, .62 + seed * .35, .51 + seed, .67, 0x666660, seed * 4);
      return;
    }
    const height = (1.65 + seed * 1.85) * (foreground ? .43 : 1);
    this.shape(cylinder, x, height * .34, z, .15, height * .67, .14, 0x593927);
    if (theme === 'village' && seed > .53) {
      this.shape(rock, x, height * .88, z, .89, .95, .73, 0x696c3f, seed * 5);
      this.shape(rock, x + .53, height * .76, z - .15, .63, .70, .56, 0x78814c, seed * 8);
      this.shape(rock, x - .46, height * .69, z + .27, .72, .60, .62, 0x515e3e, seed * 3);
      return;
    }
    this.shape(cone, x, height * .77, z, .86 + seed * .42, height * .75, .83, 0x415542, seed * 5);
    this.shape(cone, x, height * 1.08, z, .67 + seed * .24, height * .62, .66, 0x576745, seed * 5 + .4);
  }

  private house(x: number, z: number, seed: number): void {
    this.shape(box, x, .18, z, 1.81, .36, 1.82, 0x776a57);
    this.shape(box, x, 1.10, z, 1.74, 1.76, 1.7, seed > .5 ? 0xc5a980 : 0xb4a385);
    for (const side of [-1, 1]) {
      this.shape(box, x + side * .77, 1.16, z + .861, .16, 1.93, .13, wood);
      const roof = this.shapeRoof(x + side * .49, 2.30, z, side * -.60);
      this.instance(box, box, simple, roof, seed > .5 ? 0x915242 : 0x585d51);
      for (let plank = 0; plank < 4; plank++) {
        const beam = matrix(x + side * (.24 + .17 * plank), 2.46 - plank * .115, z, .043, .061, 1.98, 0);
        this.instance(box, box, simple, beam, seed > .5 ? 0xae6951 : 0x6e7765);
      }
    }
    this.shape(box, x, 1.93, z + .868, 1.78, .14, .12, wood);
    this.shape(box, x - .27, .60, z + .868, .57, 1.04, .10, wood);
    this.shape(box, x - .13, .64, z + .925, .057, .057, .045, 0xd19b57);
    this.shape(box, x + .46, 1.25, z + .873, .42, .40, .12, wood);
    this.shape(box, x + .46, 1.25, z + .94, .32, .30, .04, 0xe9b963);
    this.shape(box, x + .46, 1.25, z + .973, .046, .31, .04, wood);
    this.shape(box, x + .46, 1.25, z + .973, .32, .043, .04, wood);
    this.shape(box, x - .53, 2.43, z - .41, .28, .68, .30, stone);
    this.shape(box, x - .53, 2.77, z - .41, .37, .11, .38, 0x747366);
    if (z <= -5) this.chimneySmoke(x - .53, z - .41);
  }

  private chimneySmoke(x: number, z: number): void {
    for (let i = 0; i < 4; i++) {
      const material = new THREE.MeshBasicMaterial({ color: 0xc2b3a4, transparent: true, depthWrite: false });
      const mesh = new THREE.Mesh(rock, material);
      this.resources.push(material);
      this.object.add(mesh);
      this.chimneyPuffs.push({ mesh, x, z, phase: i / 4 + x * .019 });
    }
  }

  private shapeRoof(x: number, y: number, z: number, angle: number): THREE.Matrix4 {
    return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, angle)), new THREE.Vector3(1.12, .17, 1.94));
  }

  private market(x: number, z: number): void {
    this.shape(box, x, .77, z, 1.66, .15, .77, wood);
    for (const side of [-1, 1]) {
      this.shape(box, x + side * .76, .97, z - .34, .09, 1.94, .13, wood);
      this.shape(box, x + side * .76, .75, z + .33, .09, 1.5, .13, wood);
    }
    const cloth = [0x9c523c, 0xd3ad68, 0x9c523c, 0xd3ad68, 0x9c523c];
    for (let i = 0; i < cloth.length; i++) {
      this.shape(box, x + (i - 2) * .35, 1.72, z, .35, .09, .97, cloth[i]);
      this.shape(box, x + (i - 2) * .35, 1.65, z + .47, .35, .13, .07, cloth[i]);
    }
    for (let i = 0; i < 6; i++) {
      this.shape(rock, x + (i % 3 - 1) * .29, .91, z + (i < 3 ? .12 : -.12), .12, .077, .125, i % 2 ? 0xd4a062 : 0xbf8050);
    }
  }

  private villageEntrance(x: number, z: number): void {
    for (const side of [-1, 1]) {
      const post = x + side * 1.38;
      this.shape(box, post, 1.25, z, .20, 2.5, .22, wood);
      this.shape(box, post, .12, z, .32, .24, .34, 0x717267);
      this.shape(box, post, 2.1, z, .25, .13, .28, 0x917954);
      this.shape(box, post, 2.48, z, .33, .15, .36, 0x895737);
    }
    this.shape(box, x, 2.32, z, 3.02, .24, .26, wood);
    this.shape(box, x, 2.46, z, 3.22, .085, .33, 0xa16b44);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([-.105, 0, 0, .105, 0, 0, 0, -.32, 0], 3));
    geometry.computeVertexNormals();
    this.resources.push(geometry);
    const fabrics = [0x943f34, 0xc79646, 0x5e8060].map((color) => new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide }));
    this.resources.push(...fabrics);
    for (let i = 0; i < 9; i++) {
      const flag = new THREE.Mesh(geometry, fabrics[i % fabrics.length]);
      flag.position.set(x + (i - 4) * .272, 2.25, z + .15);
      this.object.add(flag);
      this.pennants.push(flag);
    }
  }

  private bookshelf(x: number, z: number, angle: number, color: number): void {
    if (!angle) this.model('wall', x, 0, z - .38, .5, .99, 1, 0, color);
    const position = (offset: number, depth: number) => ({
      x: x + Math.cos(angle) * offset + Math.sin(angle) * depth,
      z: z - Math.sin(angle) * offset + Math.cos(angle) * depth,
    });
    for (const side of [-1, 1]) {
      const end = position(side * .54, .12);
      this.shape(box, end.x, .82, end.z, .095, 1.59, .47, wood, angle);
    }
    const colors = [0x88704a, 0x657666, 0x934f44, 0x667386, 0x9d8b5e];
    for (let shelf = 0; shelf < 3; shelf++) {
      this.model('bookshelf', x, .27 + shelf * .53, z, .83, .85, .86, angle);
      const center = position(0, .12);
      this.shape(box, center.x, .33 + shelf * .53, center.z, 1.11, .075, .47, wood, angle);
      for (let i = 0; i < 5; i++) {
        const offset = (i - 2) * .17;
        const book = position(offset, .19);
        const height = .17 + .07 * Math.abs(Math.sin(i * 17 + shelf));
        this.shape(box, book.x, .37 + height / 2 + shelf * .53, book.z, .11, height, .20, colors[(i + shelf) % colors.length], angle);
      }
    }
  }

  private trolley(x: number, z: number): void {
    const root = new THREE.Group();
    const handle = new THREE.Group();
    const wheels: THREE.Group[] = [];
    const timber = new THREE.MeshLambertMaterial({ color: wood });
    const metal = new THREE.MeshLambertMaterial({ color: iron });
    const knob = new THREE.MeshLambertMaterial({ color: 0x96533e });
    this.resources.push(timber, metal, knob);
    const part = (parent: THREE.Group, geometry: THREE.BufferGeometry, material: THREE.Material,
      x: number, y: number, z: number, width: number, height: number, depth: number) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x, y, z);
      mesh.scale.set(width, height, depth);
      parent.add(mesh);
      return mesh;
    };
    part(root, box, timber, 0, .41, 0, .77, .26, 1.03);
    part(root, box, metal, 0, .56, -.05, .53, .22, .62);
    handle.position.set(.14, .61, .14);
    part(handle, box, metal, 0, .21, 0, .048, .44, .058);
    part(handle, rock, knob, 0, .43, 0, .087, .094, .088);
    root.add(handle);
    for (const side of [-1, 1]) {
      for (const end of [-1, 1]) {
        const axleWheel = new THREE.Group();
        axleWheel.position.set(side * .37, .35, end * .32);
        part(axleWheel, wheel, metal, 0, 0, 0, 1, 1, 1);
        for (const angle of [0, Math.PI / 3, -Math.PI / 3]) {
          part(axleWheel, box, timber, 0, 0, 0, .05, .55, .045).rotation.x = angle;
        }
        part(axleWheel, rock, metal, side * .02, 0, 0, .094, .095, .095);
        root.add(axleWheel);
        wheels.push(axleWheel);
      }
    }
    root.position.set(x, 0, z);
    this.object.add(root);
    this.trolleyArt = { root, handle, wheels, x, z };
  }

  animateTrolley(pull: number, travel: number): void {
    const trolley = this.trolleyArt;
    if (!trolley) return;
    trolley.handle.rotation.x = .86 * pull;
    trolley.root.position.set(trolley.x + travel * .56, Math.sin(travel * Math.PI) * .09, trolley.z - travel * 1.78);
    trolley.root.rotation.y = -.29 * travel;
    for (const wheel of trolley.wheels) wheel.rotation.x = travel * 6.4;
  }

  private openBook(x: number, y: number, z: number): void {
    this.shape(box, x, y, z, .66, .066, .48, 0x653b2b);
    for (const side of [-1, 1]) {
      this.shape(box, x + side * .16, y + .042, z, .28, .033, .42, 0xd9bc84);
      for (let i = 0; i < 4; i++) this.shape(box, x + side * .16, y + .061, z + (i - 1.5) * .061, .16, .006, .013, 0x887056);
    }
  }

  private journalTable(x: number, z: number): void {
    this.shape(box, x, .76, z, 1.29, .14, 1.07, wood);
    for (const side of [-1, 1]) {
      for (const end of [-1, 1]) this.shape(box, x + side * .49, .36, z + end * .39, .15, .72, .15, wood);
    }
    this.buildJournal(x + .10, .91, z + .15);
    this.shape(cylinder, x - .33, .85, z - .30, .16, .038, .16, 0x7f887d);
    this.shape(box, x + .23, .85, z - .31, .055, .037, .27, iron, -.39);
  }

  private buildJournal(x: number, y: number, z: number): void {
    this.shape(box, x + .18, y - .053, z, .405, .048, .53, 0x63382f);
    this.shape(box, x + .192, y - .02, z, .364, .044, .48, 0xd8ba84);
    this.shape(box, x, y - .02, z, .065, .093, .53, 0x744539);
    for (let i = 0; i < 5; i++) this.shape(box, x + .185, y + .004, z + (i - 2) * .064, .23, .003, .012, 0x82664a);

    const cover = new THREE.Group();
    cover.position.set(x, y + .017, z);
    const leather = new THREE.MeshLambertMaterial({ color: 0x6d3e36 });
    const paper = new THREE.MeshLambertMaterial({ color: 0xe2c791 });
    const ink = new THREE.MeshLambertMaterial({ color: 0x785637 });
    const stain = new THREE.MeshLambertMaterial({ color: 0x823c32 });
    this.resources.push(leather, paper, ink, stain);
    const piece = (material: THREE.Material, ox: number, oy: number, oz: number, width: number, height: number, depth: number) => {
      const mesh = new THREE.Mesh(box, material);
      mesh.position.set(ox, oy, oz);
      mesh.scale.set(width, height, depth);
      cover.add(mesh);
    };
    piece(leather, .19, .009, 0, .41, .044, .53);
    piece(paper, .197, -.019, 0, .36, .024, .477);
    for (let i = 0; i < 5; i++) piece(ink, .194, -.032, (i - 2) * .064, .227, .004, .013);
    piece(stain, .300, -.035, .149, .077, .006, .056);
    piece(stain, .276, -.035, .108, .040, .005, .033);
    this.journalCover = cover;
    this.object.add(cover);
  }

  openJournal(amount: number): void {
    if (this.journalCover) this.journalCover.rotation.z = Math.PI * amount;
  }

  private tallyMarks(x: number, z: number): void {
    for (let row = 0; row < 6; row++) {
      for (let group = 0; group < 6; group++) {
        const start = x + group * .29 - .77 + Math.sin(row * 2.9 + group) * .042;
        const y = 1.97 - row * .18;
        for (let mark = 0; mark < 4; mark++) {
          this.shape(box, start + mark * .048, y, z, .014, .11, .016, 0x404548);
        }
        this.shape(box, start + .071, y, z + .004, .20, .012, .018, 0x53504e);
      }
    }
  }

  private parchment(x: number, y: number, z: number): { sheet: THREE.Group; floor: THREE.Vector3 } {
    const sheet = new THREE.Group();
    const floor = new THREE.Vector3(x, y, z);
    const paper = new THREE.MeshLambertMaterial({ color: 0xd5b684 });
    const ink = new THREE.MeshLambertMaterial({ color: 0x765537 });
    const stroke = (material: THREE.Material, ox: number, oy: number, oz: number, width: number, height: number, length: number, angle = 0) => {
      const piece = new THREE.Mesh(box, material);
      piece.position.set(ox, oy, oz);
      piece.scale.set(width, height, length);
      piece.rotation.y = angle;
      sheet.add(piece);
    };
    stroke(paper, 0, 0, 0, .55, .03, .71);
    stroke(ink, -.11, .018, -.04, .022, .006, .33, -.28);
    stroke(ink, .02, .018, .12, .29, .006, .022, -.18);
    stroke(ink, .14, .018, -.15, .11, .006, .11, Math.PI / 4);
    sheet.position.copy(floor);
    this.resources.push(paper, ink);
    this.object.add(sheet);
    return { sheet, floor };
  }

  private well(x: number, z: number): void {
    this.shape(cylinder, x, .34, z, .66, .69, .66, stone);
    this.shape(cylinder, x, .70, z, .56, .015, .56, 0x264747);
    this.shape(box, x - .54, .92, z, .09, 1.83, .09, wood);
    this.shape(box, x + .54, .92, z, .09, 1.83, .09, wood);
    this.shape(box, x, 1.76, z, 1.25, .13, .4, wood);
  }

  private vat(x: number, z: number): void {
    this.shape(cylinder, x, .51, z, .76, 1.02, .76, 0x374942);
    this.shape(cylinder, x, .12, z, .84, .19, .84, 0x867654);
    this.shape(cylinder, x, .89, z, .80, .09, .80, 0x897753);
    for (let i = 0; i < 9; i++) {
      const angle = i * Math.PI * 2 / 9;
      this.shape(box, x + Math.cos(angle) * .745, .51, z + Math.sin(angle) * .745,
        .10, .66, .09, 0x6f7055, -angle);
    }
    const rim = new THREE.TorusGeometry(.73, .078, 6, 24);
    rim.rotateX(-Math.PI / 2);
    this.shape(rim, x, 1.055, z, 1, 1, 1, 0x9e865c);
    const surface = new THREE.CircleGeometry(.69, 24);
    surface.rotateX(-Math.PI / 2);
    const glow = new THREE.MeshLambertMaterial({ color: 0x73beaa, emissive: 0x3f9a7d, emissiveIntensity: .28 });
    const liquid = new THREE.Mesh(surface, glow);
    liquid.position.set(x, 1.035, z);
    this.object.add(liquid);
    this.resources.push(rim, surface, glow);
    const light = new THREE.PointLight(0x76e3b5, 14, 6);
    light.position.set(x, 1.23, z);
    this.object.add(light);
  }

  private prepareRubble(pillars: readonly Point[]): void {
    const limestone = [0x536762, 0x687974, 0x60726a, 0x50645e].map((color) => new THREE.MeshLambertMaterial({ color }));
    const stones: FallingStone[] = [];
    for (const [column, { x, z }] of pillars.entries()) {
      for (let i = 0; i < limestone.length; i++) {
        const material = limestone[i];
        const block = new THREE.Mesh(i === 0 ? box : cylinder, material);
        const height = [.34, .87, .87, .37][i];
        const radius = i === 1 || i === 2 ? .35 : .47;
        const start = new THREE.Vector3(x, [.17, .78, 1.65, 2.27][i], z);
        const angle = column * 1.42 + i * 2.17;
        const spread = i === 0 ? 0 : .31 + i * .19;
        const rest = new THREE.Vector3(x + Math.cos(angle) * spread, i === 0 ? .16 : .28 + i * .022, z + Math.sin(angle) * spread);
        block.position.copy(start);
        block.scale.set(i === 0 ? .99 : radius, height, i === 0 ? .99 : radius);
        this.object.add(block);
        stones.push({ block, start, rest, turn: i === 0 ? 0 : angle, delay: .56 + column * .08 + i * .034 });
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pillars.length * 14 * 3), 3));
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const drawing = canvas.getContext('2d')!;
    const haze = drawing.createRadialGradient(32, 32, 1, 32, 32, 31);
    haze.addColorStop(0, '#ffffffb8');
    haze.addColorStop(.38, '#ffffff62');
    haze.addColorStop(1, '#ffffff00');
    drawing.fillStyle = haze;
    drawing.fillRect(0, 0, 64, 64);
    const texture = new THREE.CanvasTexture(canvas);
    const material = new THREE.PointsMaterial({ color: 0xc6c0b1, size: .78, map: texture, transparent: true, depthWrite: false });
    const dust = new THREE.Points(geometry, material);
    dust.frustumCulled = false;
    dust.visible = false;
    this.object.add(dust);
    this.resources.push(...limestone, geometry, material, texture);
    this.rubble = { pillars, stones, dust };
  }

  animateRubble(elapsed: number, reducedMotion: boolean): void {
    if (!this.rubble) return;
    for (const { block, start, rest, turn, delay } of this.rubble.stones) {
      const fall = THREE.MathUtils.clamp((elapsed - delay) / .66, 0, 1);
      block.position.lerpVectors(start, rest, fall * fall);
      if (!reducedMotion && fall < 1) block.position.x += Math.sin(elapsed * 49 + turn) * Math.sin(Math.PI * fall) * .044;
      block.rotation.set(Math.sin(turn) * fall * 1.34, turn * fall * .4, Math.cos(turn) * fall * (turn === 0 ? 0 : 1.39));
    }
    const { dust, pillars } = this.rubble;
    const fade = THREE.MathUtils.smoothstep(elapsed, .76, 1.28) * (1 - THREE.MathUtils.smoothstep(elapsed, 1.64, 2.35));
    dust.visible = fade > 0;
    dust.material.opacity = .63 * fade;
    if (!dust.visible) return;
    const points = dust.geometry.getAttribute('position');
    pillars.forEach(({ x, z }, column) => {
      for (let i = 0; i < 14; i++) {
        const angle = i * 2.399 + column * 1.17;
        const reach = (.18 + i % 5 * .12) * (1 + Math.max(0, elapsed - .7));
        points.setXYZ(column * 14 + i, x + Math.cos(angle) * reach, .14 + (i % 9) * reach * .16, z + Math.sin(angle) * reach);
      }
    });
    points.needsUpdate = true;
  }

  private hangKeepBanners(z: number): void {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 256;
    const drawing = canvas.getContext('2d')!;
    drawing.beginPath();
    drawing.moveTo(4, 2);
    drawing.lineTo(124, 2);
    drawing.lineTo(124, 252);
    drawing.lineTo(64, 223);
    drawing.lineTo(4, 252);
    drawing.closePath();
    drawing.clip();

    const dyedCloth = drawing.createLinearGradient(0, 0, 128, 0);
    dyedCloth.addColorStop(0, '#3b202c');
    dyedCloth.addColorStop(.44, '#773b49');
    dyedCloth.addColorStop(1, '#48242f');
    drawing.fillStyle = dyedCloth;
    drawing.fillRect(0, 0, 128, 256);
    drawing.strokeStyle = '#c49e6a';
    drawing.lineWidth = 4;
    drawing.beginPath();
    drawing.moveTo(13, 10);
    drawing.lineTo(13, 237);
    drawing.lineTo(64, 212);
    drawing.lineTo(115, 237);
    drawing.lineTo(115, 10);
    drawing.closePath();
    drawing.stroke();
    drawing.strokeStyle = '#b68d65';
    drawing.lineWidth = 2;
    drawing.beginPath();
    drawing.ellipse(64, 117, 36, 57, 0, 0, Math.PI * 2);
    drawing.stroke();
    drawing.fillStyle = '#d3ae7a';
    for (const [x, y] of [[40, 106], [56, 88], [72, 106]]) {
      drawing.fillRect(x, y + 5, 16, 144 - y);
      for (const gap of [0, 6, 12]) drawing.fillRect(x + gap, y, 4, 7);
    }
    drawing.fillStyle = '#54303a';
    drawing.fillRect(62, 118, 4, 11);

    const cloth = new THREE.CanvasTexture(canvas);
    cloth.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.MeshLambertMaterial({ map: cloth, alphaTest: .48, side: THREE.DoubleSide });
    for (const x of [-2.63, 2.63]) {
      const geometry = new THREE.PlaneGeometry(1.43, 2.24, 12, 14);
      const banner = new THREE.Mesh(geometry, material);
      banner.position.set(x, 2.06, z);
      this.object.add(banner);
      this.keepBanners.push(geometry);
      this.resources.push(geometry);
      this.shape(box, x, 3.18, z + .027, 1.62, .078, .088, 0x816248);
      for (const side of [-1, 1]) this.shape(rock, x + side * .82, 3.18, z + .027, .085, .085, .085, 0x9f8356);
    }
    this.resources.push(cloth, material);
  }

  private ballista(x: number, z: number): void {
    this.shape(box, x, .22, z, 2.05, .24, .48, wood);
    this.shape(box, x, .49, z, .35, .36, 1.3, wood);
    this.shape(box, x, .78, z, .24, .23, 2.5, wood, .08);
    this.shape(box, x - .53, .86, z - .57, 1.23, .13, .21, wood, .42);
    this.shape(box, x + .58, .86, z - .57, 1.23, .13, .21, wood, -.42);
    this.shape(box, x, .91, z - .36, 2.12, .025, .025, iron);
  }

  private arena({ x, z }: Point): void {
    this.shape(cylinder, x, .015, z - .24, 2.92, .08, 2.92, 0x8a6a4b);
    this.shape(cylinder, x, .053, z - .24, 2.74, .016, 2.74, 0xc49863);
    this.ring(2.47, 2.52, 0x9f713f, { x, z: z - .24 });
    const cloths = [0x6c3743, 0x4f6660, 0x4b506c, 0x917648].map((color) => new THREE.MeshLambertMaterial({ color }));
    const skin = [0x996b51, 0xd0a376, 0x724732].map((color) => new THREE.MeshLambertMaterial({ color }));
    this.resources.push(...cloths, ...skin);
    for (const side of [-1, 1]) {
      for (let row = 0; row < 3; row++) {
        const platformX = x + side * (3.73 + row * .94);
        const height = .36 + row * .45;
        this.shape(box, platformX, height / 2, z - .85, .97, height, 5.74, 0x6c5e5b);
        this.shape(box, platformX, height, z - .85, .99, .10, 5.78, 0x9b8370);
        this.shape(box, platformX, height + .19, z - .85, .42, .34, 5.27, 0x6f4c3a);
        for (let seat = 0; seat < 4; seat++) {
          const index = row * 4 + seat + (side === 1 ? 12 : 0);
          const seed = (Math.sin(index * 73.3) + 1) / 2;
          const cloth = cloths[(index + row) % cloths.length];
          const face = skin[(index + row * 2) % skin.length];
          const seatZ = z - 2.73 + seat * 1.16 + (row % 2) * .27;
          this.arenaSpectator(platformX, height + .34, seatZ, Math.atan2(x - platformX, .15 - seatZ), seed, cloth, face);
        }
      }
      this.shape(box, x + side * 3.18, .33, z - .85, .17, .12, 5.93, 0x9b713e);
      for (const post of [-3.7, -1.8, .1, 2]) {
        this.shape(box, x + side * 3.18, .23, z + post, .15, .46, .15, wood);
      }
      this.torch(x + side * 2.68, 1.1, z - 3.15, false);
    }
    const bronze = new THREE.MeshLambertMaterial({ color: 0xc39555, side: THREE.DoubleSide });
    const bellShape = new THREE.LatheGeometry([
      new THREE.Vector2(.12, 0), new THREE.Vector2(.18, -.03), new THREE.Vector2(.22, -.17),
      new THREE.Vector2(.24, -.37), new THREE.Vector2(.34, -.49), new THREE.Vector2(.35, -.56),
      new THREE.Vector2(.29, -.55), new THREE.Vector2(.29, -.49),
    ], 16);
    this.resources.push(bronze, bellShape);
    this.arenaBell = new THREE.Group();
    this.arenaBell.position.set(x, 2.38, z - 4.68);
    this.arenaBell.add(new THREE.Mesh(bellShape, bronze));
    this.object.add(this.arenaBell);
    this.shape(box, x, 2.43, z - 4.68, 1.93, .19, .35, wood);
    for (const side of [-1, 1]) this.shape(box, x + side * .87, 1.25, z - 4.68, .22, 2.5, .25, wood);
  }

  private arenaSpectator(x: number, y: number, z: number, angle: number, seed: number, cloth: THREE.Material, face: THREE.Material): void {
    const body = new THREE.Group();
    body.position.set(x, y, z);
    body.rotation.y = angle;
    body.scale.setScalar(.90 + seed * .21);
    const torso = new THREE.Mesh(rock, cloth);
    torso.position.y = .27;
    torso.scale.set(.29, .36, .19);
    const hood = new THREE.Mesh(rock, cloth);
    hood.position.set(0, .69, -.035);
    hood.scale.set(.20, .24, .17);
    const head = new THREE.Mesh(rock, face);
    head.position.set(0, .66, .09);
    head.scale.set(.123, .145, .095);
    const hand = new THREE.Group();
    hand.position.set(.22, .46, .027);
    const sleeve = new THREE.Mesh(rock, cloth);
    sleeve.position.y = .155;
    sleeve.scale.set(.080, .205, .082);
    const fist = new THREE.Mesh(rock, face);
    fist.position.y = .34;
    fist.scale.setScalar(.072);
    hand.add(sleeve, fist);
    body.add(torso, hood, head, hand);
    this.object.add(body);
    this.spectators.push({ body, hand, seed, angle });
  }

  animateVerdict(elapsed: number, reducedMotion: boolean): void {
    if (!this.arenaBell) return;
    this.verdictTime = elapsed;
    const ring = Math.max(0, elapsed - .46);
    this.arenaBell.rotation.x = reducedMotion ? 0 : Math.sin(ring * 14) * Math.max(0, 1 - ring / 1.19) * .48;
  }

  private templeGate(x: number, z: number): void {
    for (const side of [-1, 1]) {
      this.model('column', x + side * 1.29, 0, z, .95, 2.4, .95, 0, 0xa49ca5);
      this.shape(box, x + side * 1.29, 2.92, z, .77, .20, .69, 0x76698a);
      this.shape(box, x + side * 1.08, 1.41, z - .96, .28, 2.82, 1.86, 0x46444f);
    }
    this.model('floor', x, .027, z - .37, .82, .75, 1.18, 0, 0x817782);
    this.shape(box, x, 1.42, z - 1.87, 2.08, 2.84, .18, 0x1c2229);
    this.shape(box, x, 2.83, z - .94, 2.44, .22, 2.04, 0x5a5362);
    this.shape(box, x, 3.13, z, 3.21, .28, .58, 0x857592);
    this.shape(box, x, 3.38, z, 3.52, .22, .76, 0xa397ad);
    const light = new THREE.PointLight(0xb9a3df, 7, 3.8);
    light.position.set(x, 1.77, z - .67);
    this.object.add(light);
  }

  private templeInlay({ x, z }: Point): void {
    this.ring(1.51, 1.55, 0xb39c72, { x, z });
    this.ring(1.36, 1.38, 0x9e8e81, { x, z });
    for (let i = 0; i < 8; i++) {
      const angle = i * Math.PI / 4;
      this.shape(box, x + Math.sin(angle) * 1.44, .065, z + Math.cos(angle) * 1.44, .15, .024, .12, 0x9b8778, angle);
    }
  }

  private canopy(x: number, z: number): void {
    for (const side of [-1, 1]) {
      this.model('column', x + side * 3.1, 0, z + .66, 1, 2.55, 1, 0, 0xadadc9);
      this.shape(box, x + side * 3.1, 3.05, z + .66, .58, .15, .58, 0x7c628d);
    }
    this.shape(box, x, 3.22, z + .48, 6.65, .19, .42, 0x6c5988);
    const colors = [0x806794, 0xc9a57c, 0x7673a0, 0xc9a57c];
    for (let i = 0; i < 12; i++) {
      this.shape(box, x + (i - 5.5) * .53, 3.28, z - .64, .53, .062, 2.6, colors[i % colors.length]);
    }
  }

  private burialSlab(x: number, z: number, seed: number): void {
    const angle = .2 - seed * .43;
    this.shape(box, x, .11, z, .81, .24, 1.66, 0x4e5351, angle);
    this.shape(box, x, .25, z, .61, .084, 1.47, 0x705e55, angle);
    this.shape(rock, x, .34, z - .43, .16, .12, .15, 0xb5a788);
    this.shape(box, x - .065, .33, z + .15, .10, .055, .53, 0x9a917c, angle - .12);
    this.shape(box, x + .075, .33, z + .15, .10, .055, .53, 0x9a917c, angle + .12);
  }

  private buildGateFrame({ x, z }: Point, sideWall = false): void {
    const masonry = (offset: number, height: number, inset: number, width: number, size: number, depth: number, color: number) => {
      if (sideWall) this.shape(box, x + inset, height, z + offset, depth, size, width, color);
      else this.shape(box, x + offset, height, z + inset, width, size, depth, color);
    };
    for (const side of [-1, 1]) {
      masonry(side * .80, 1.20, 0, .36, 2.38, .66, 0x627571);
      masonry(side * .80, .16, .015, .46, .28, .75, 0x4b5c5a);
      masonry(side * .80, 1.93, .02, .42, .25, .73, 0x4b5c5a);
    }
    masonry(0, 2.40, 0, 1.98, .35, .69, 0x6c7c78);
    masonry(0, 2.62, 0, 2, .12, .77, 0x4b5c5a);
  }

  private buildGate(opening: Point): Gate {
    this.buildGateFrame(opening);
    const { x, z } = opening;
    const door = new THREE.Group();
    door.position.set(x - .72, 0, z + .24);
    const metal = new THREE.MeshLambertMaterial({ color: 0x314441 });
    const brass = new THREE.MeshLambertMaterial({ color: 0xc19a56 });
    this.resources.push(metal, brass);
    const bar = (ox: number, y: number, width: number, height: number, material = metal) => {
      const part = new THREE.Mesh(box, material);
      part.position.set(ox, y, .01);
      part.scale.set(width, height, .09);
      door.add(part);
    };
    for (let i = 0; i < 6; i++) bar(.04 + i * .274, 1.12, .063, 2.19);
    for (const y of [.28, 1.05, 1.91]) bar(.72, y, 1.43, .095);
    bar(1.29, 1.08, .19, .24, brass);
    this.object.add(door);

    const lightGeometry = new THREE.PlaneGeometry(1.26, 2.19);
    const lightMaterial = new THREE.MeshBasicMaterial({ color: 0x94b5d8, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    const light = new THREE.Mesh(lightGeometry, lightMaterial);
    light.position.set(x, 1.10, z - .69);
    light.visible = false;
    this.object.add(light);
    this.resources.push(lightGeometry, lightMaterial);
    return { opening, door, light };
  }

  private buildCastleDoor(opening: Point): void {
    this.buildGateFrame(opening, true);
    const frame = new THREE.Group();
    frame.position.set(opening.x, 0, opening.z);
    frame.rotation.y = -Math.sign(opening.x) * Math.PI / 2;
    const hinge = new THREE.Group();
    hinge.position.set(-.74, 0, .12);
    frame.add(hinge);
    const planks = [0x5e4337, 0x745143, 0x684a3d].map((color) => new THREE.MeshLambertMaterial({ color }));
    const binding = new THREE.MeshLambertMaterial({ color: 0x414851 });
    const latch = new THREE.MeshLambertMaterial({ color: 0xc28d58 });
    this.resources.push(...planks, binding, latch);
    const panel = (material: THREE.Material, x: number, y: number, z: number, width: number, height: number, depth: number) => {
      const mesh = new THREE.Mesh(box, material);
      mesh.position.set(x, y, z);
      mesh.scale.set(width, height, depth);
      hinge.add(mesh);
    };
    for (let i = 0; i < 6; i++) panel(planks[i % planks.length], .13 + i * .245, 1.15, 0, .245, 2.19, .13);
    for (const y of [.43, 1.81]) {
      panel(binding, .745, y, .072, 1.46, .12, .047);
      for (let i = 0; i < 4; i++) panel(latch, .20 + i * .35, y, .104, .052, .052, .022);
    }
    panel(binding, 1.23, 1.05, .086, .19, .23, .048);
    panel(latch, 1.27, 1.05, .132, .15, .075, .046);
    this.object.add(frame);
    this.castleDoors.push({ opening, hinge });
  }

  get castlePassage(): Point | undefined {
    const left = this.castleDoors.find(({ opening }) => opening.x < 0);
    return left ? { x: left.opening.x - .4, z: left.opening.z } : undefined;
  }

  openCastleDoor(amount: number): void {
    const left = this.castleDoors.find(({ opening }) => opening.x < 0);
    if (left) left.hinge.rotation.y = amount * 1.39;
  }

  get cellExit(): Point | undefined { return this.cellGate?.opening; }

  openCellGate(amount: number): void {
    if (this.cellGate) this.openGate(this.cellGate, amount);
  }

  private openGate(gate: Gate, amount: number): void {
    gate.door.rotation.y = amount * 1.42;
    gate.light.visible = amount > .02;
    gate.light.material.opacity = amount * .48;
  }

  blocksGate(point: Point): boolean {
    const gate = this.cellGate ?? this.counterweight?.gate;
    if (gate && gate.door.rotation.y < 1 && Math.abs(point.x - gate.opening.x) < .96 && point.z < gate.opening.z + .56) return true;
    return this.castleDoors.some(({ opening, hinge }) =>
      hinge.rotation.y < 1 && Math.abs(point.z - opening.z) < .97
      && point.x * Math.sign(opening.x) > Math.abs(opening.x) - .44);
  }

  private buildCounterweight({ weight, plate, gate }: CounterweightPuzzle): void {
    const stoneGroup = new THREE.Group();
    const plateGroup = new THREE.Group();
    stoneGroup.position.set(weight.x, .27, weight.z);
    plateGroup.position.set(plate.x, .14, plate.z);

    const granite = new THREE.MeshLambertMaterial({ color: 0x415461 });
    const bronze = new THREE.MeshLambertMaterial({ color: 0x9c774b });
    const rune = new THREE.MeshLambertMaterial({ color: 0x8fcae7, emissive: 0x568dab, emissiveIntensity: .56 });
    const inlay = new THREE.MeshLambertMaterial({ color: 0xc08d58, emissive: 0xd39149, emissiveIntensity: .24 });
    this.resources.push(granite, bronze, rune, inlay);
    const slab = (root: THREE.Group, geometry: THREE.BufferGeometry, material: THREE.Material,
      x: number, y: number, z: number, width: number, height: number, depth: number) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x, y, z);
      mesh.scale.set(width, height, depth);
      root.add(mesh);
      return mesh;
    };
    slab(stoneGroup, cylinder, granite, 0, 0, 0, .45, .43, .45);
    slab(stoneGroup, cylinder, bronze, 0, -.14, 0, .462, .056, .462);
    slab(stoneGroup, cylinder, bronze, 0, .145, 0, .462, .056, .462);
    slab(stoneGroup, box, rune, 0, .223, 0, .06, .018, .38);
    for (const side of [-1, 1]) {
      const branch = slab(stoneGroup, box, rune, side * .11, .223, -.035, .30, .018, .054);
      branch.rotation.y = side * .77;
    }
    this.shape(cylinder, plate.x, .075, plate.z, .88, .15, .88, 0x424e4b);
    slab(plateGroup, cylinder, inlay, 0, 0, 0, .72, .12, .72);
    slab(plateGroup, cylinder, granite, 0, .08, 0, .49, .045, .49);
    for (let z = plate.z - 1; z > gate.z + .2; z -= .7) {
      slab(this.object, box, inlay, plate.x, .068, z, .09, .028, .24);
    }
    this.object.add(stoneGroup, plateGroup);
    const gateway = this.buildGate(gate);
    const seal = new THREE.Group();
    seal.position.set(.72, 1.23, .14);
    const outline = new THREE.RingGeometry(.21, .246, 6);
    const sealGlow = new THREE.MeshBasicMaterial({ color: 0x8fd6ef, transparent: true, opacity: .82, depthWrite: false, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(outline, sealGlow);
    ring.rotation.z = Math.PI / 2;
    seal.add(ring);
    for (const angle of [-.72, 0, .72]) {
      const stroke = slab(seal, box, sealGlow, 0, 0, 0, .041, .32, .025);
      stroke.rotation.z = angle;
    }
    gateway.door.add(seal);
    this.resources.push(outline, sealGlow);
    this.counterweight = { gate: gateway, stone: stoneGroup, plate: plateGroup, seal, sealGlow, rune, inlay };
  }

  moveCounterweight(x: number, y: number, z: number, angle: number, glow: number): void {
    if (!this.counterweight) return;
    const { stone, rune } = this.counterweight;
    stone.position.set(x, y, z);
    stone.rotation.y = angle;
    rune.emissiveIntensity = .56 + glow * 1.05;
  }

  warmFrostSeal(amount: number): void {
    if (!this.counterweight) return;
    const { seal, sealGlow } = this.counterweight;
    seal.visible = amount < 1;
    seal.scale.setScalar(1 + amount * .29);
    sealGlow.color.setHex(0x8fd6ef).lerp(warmSealColor, Math.min(amount * 2, 1));
    sealGlow.opacity = .82 * (1 - amount);
  }

  openCounterweightGate(amount: number, platePressed = true): void {
    if (!this.counterweight) return;
    const { gate, plate, inlay } = this.counterweight;
    this.openGate(gate, amount);
    if (!platePressed) return;
    this.counterweight.seal.visible = amount < 1;
    this.counterweight.sealGlow.opacity = .82 * (1 - amount);
    plate.position.y = .14 - amount * .055;
    inlay.color.setHex(0x76b997);
    inlay.emissive.setHex(0x549c7d);
    inlay.emissiveIntensity = .4 + amount * .7;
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
  }

  private buildCookie(): THREE.Group {
    const cookie = new THREE.Group();
    const dough = new THREE.MeshLambertMaterial({ color: 0xe1ae64, emissive: 0xad6c32, emissiveIntensity: .18 });
    const chocolate = new THREE.MeshLambertMaterial({ color: 0x503026 });
    const base = new THREE.Mesh(cylinder, dough);
    base.scale.set(.23, .064, .22);
    cookie.add(base);
    for (const [x, z] of [[-.12, -.07], [-.028, -.12], [.11, -.056], [.06, .105], [-.082, .083], [.01, .023]]) {
      const chip = new THREE.Mesh(rock, chocolate);
      chip.position.set(x, .036, z);
      chip.scale.set(.039, .023, .038);
      chip.rotation.y = x * 16;
      cookie.add(chip);
    }
    cookie.visible = false;
    this.object.add(cookie);
    this.resources.push(dough, chocolate);
    return cookie;
  }

  placeCookie(hand: THREE.Vector3, point: Point, amount: number, heading: number, lift: number): void {
    if (!this.cookie) return;
    this.cookie.visible = true;
    this.cookie.position.set(
      THREE.MathUtils.lerp(hand.x, point.x, amount),
      THREE.MathUtils.lerp(hand.y, .10 + lift, amount),
      THREE.MathUtils.lerp(hand.z, point.z, amount),
    );
    this.cookie.rotation.set(-.42 * (1 - amount) + lift * .24, heading, 0);
  }

  private scorchCrate(): void {
    this.crateScorched = true;
    this.magicTarget?.traverse((part) => {
      if (part instanceof THREE.Mesh && part.material instanceof THREE.MeshStandardMaterial) {
        const material = part.material.clone();
        material.color.setHex(0x493428);
        part.material = material;
        this.resources.push(material);
      }
    });
  }

  spell(kind: 'fire' | 'ripples' | 'souls', point: Point, now?: number, duration?: number): void {
    for (const ring of this.spells) {
      ring.removeFromParent();
      ring.geometry.dispose();
      ring.material.dispose();
      this.resources.splice(this.resources.indexOf(ring.geometry), 1);
      this.resources.splice(this.resources.indexOf(ring.material), 1);
    }
    this.spells.length = 0;
    if (this.embers) {
      this.embers.removeFromParent();
      for (const resource of [this.embers.geometry, this.embers.material]) {
        this.resources.splice(this.resources.indexOf(resource), 1);
        resource.dispose();
      }
      this.embers = undefined;
    }
    this.kind = kind;
    this.castAt = now ?? -Infinity;
    this.castUntil = now !== undefined && duration !== undefined ? now + duration : Infinity;
    const color = kind === 'fire' ? 0xff9857 : kind === 'souls' ? 0x86e4b5 : 0x85d9f4;
    if (this.magicTarget) point = this.magicBase;
    for (let i = 0; i < 3; i++) this.spells.push(this.ring(.85, .94, color, point, .13 + i * .4));
    if (kind === 'fire' || kind === 'souls') {
      this.addEmbers(point.x, this.magicTarget || kind === 'fire' ? .27 : 1.01, point.z, color, kind === 'fire' ? .095 : .075, 56);
    }
  }

  private buildSpellBolt(): SpellBolt {
    const root = new THREE.Group();
    const geometry = new THREE.SphereGeometry(1, 10, 8);
    const light = new THREE.MeshBasicMaterial();
    const trail = new THREE.MeshBasicMaterial({
      transparent: true, opacity: .38, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const core = new THREE.Mesh(geometry, light);
    core.scale.set(.11, .11, .16);
    const halo = new THREE.Mesh(geometry, trail);
    halo.scale.set(.22, .22, .25);
    const wake = new THREE.Mesh(geometry, trail);
    wake.scale.set(.075, .075, .40);
    wake.position.z = -.31;
    root.add(core, halo, wake);
    root.visible = false;
    this.object.add(root);
    this.resources.push(geometry, light, trail);
    return { root, light, trail };
  }

  get practiceTarget(): Point { return this.magicBase; }

  moveSpellBolt(word: 'fire' | 'ripples', origin: THREE.Vector3, progress: number, destination?: THREE.Vector3): void {
    const bolt = this.spellBolt;
    if (!bolt) return;
    const { root, light, trail } = bolt;
    const target = destination ?? this.magicBase;
    root.visible = true;
    root.position.lerpVectors(origin, target, progress);
    root.position.y += (destination ? 0 : .57 * progress) + Math.sin(progress * Math.PI) * .57;
    root.rotation.y = Math.atan2(target.x - origin.x, target.z - origin.z);
    root.scale.setScalar(.77 + Math.sin(progress * Math.PI) * .42);
    light.color.setHex(word === 'fire' ? 0xffd493 : 0xc6f0fb);
    trail.color.setHex(word === 'fire' ? 0xf88a4a : 0x74d7ff);
  }

  hideSpellBolt(): void {
    if (this.spellBolt) this.spellBolt.root.visible = false;
  }

  private addEmbers(x: number, y: number, z: number, color: number, size: number, count: number): void {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    const material = new THREE.PointsMaterial({ color, size, transparent: true, opacity: .64, depthWrite: false, blending: THREE.AdditiveBlending });
    this.embers = new THREE.Points(geometry, material);
    this.embers.frustumCulled = false;
    this.embers.position.set(x, y, z);
    this.resources.push(geometry, material);
    this.object.add(this.embers);
  }

  update(time: number, reducedMotion: boolean, marker: boolean, near: boolean, danger?: EnemyAttack): void {
    for (const { body, hand, seed, angle } of this.spectators) {
      const vote = this.verdictTime - seed * .38;
      const raised = THREE.MathUtils.smoothstep(vote, .78, 1.19) * (1 - THREE.MathUtils.smoothstep(vote, 1.71, 2.21));
      const sway = reducedMotion ? 0 : Math.sin(time * 1.75 + seed * 8) * .043;
      body.rotation.y = angle + sway * 2.4;
      body.rotation.z = sway - raised * .11;
      hand.rotation.set(2.6 - raised * 2.82, .17, -.32 - raised * .21);
    }
    for (const mist of this.groundMist) mist.uniforms.clock.value = reducedMotion ? 0 : time;
    this.pennants.forEach((flag, index) => {
      flag.rotation.x = reducedMotion ? 0 : .20 + Math.sin(time * 2.5 + index * .64) * .31;
      flag.rotation.z = reducedMotion ? 0 : Math.sin(time * 2.5 + index * .64 + .8) * .13;
    });
    this.keepBanners.forEach((banner, index) => {
      const vertices = banner.getAttribute('position');
      for (let i = 0; i < vertices.count; i++) {
        const x = vertices.getX(i);
        const loose = (1.12 - vertices.getY(i)) / 2.24;
        const movement = reducedMotion ? 0 : Math.sin(x * 7 + time * 1.5 + index * 1.7) * .047;
        vertices.setZ(i, loose * (.035 * Math.sin(x * 12) + movement));
      }
      vertices.needsUpdate = true;
    });
    for (const { mesh, x, z, phase } of this.chimneyPuffs) {
      const drift = ((reducedMotion ? .5 : time * .22) + phase + 1) % 1;
      mesh.position.set(x + drift * .76, 2.86 + drift * 1.76, z - drift * .16);
      mesh.scale.setScalar(.09 + drift * .44);
      mesh.material.opacity = Math.sin(drift * Math.PI) * .29;
    }
    this.updateWindowDust(reducedMotion ? 0 : time);
    this.marker.visible = marker;
    this.marker.material.color.setHex(danger === 'cleave' ? 0xf05957 : danger ? 0xea8159 : near ? 0xf6d58a : 0xc3a16b);
    this.marker.material.opacity = near ? .84 : .58;
    this.marker.scale.setScalar(danger === 'cleave' ? 1.85 : danger ? 1.5 : 1);
    this.marker.position.set(this.focus.x, .067, this.focus.z);
    this.sparks.position.y = reducedMotion ? 0 : Math.sin(time * .34) * .3;
    this.sparks.rotation.y = reducedMotion ? 0 : time * .014;
    for (const { flame, light, seed, size } of this.torches) {
      const flicker = reducedMotion ? 0 : Math.sin(time * 9 + seed) * .1 + Math.sin(time * 21 + seed) * .06;
      flame.scale.set(.10 + flicker * .09, .24 + flicker * .22, .105).multiplyScalar(size);
      if (light) light.intensity = (27 + flicker * 26) * size;
    }
    const spellFade = 1 - THREE.MathUtils.smoothstep(time, this.castUntil - .48, this.castUntil);
    this.spells.forEach((ring, i) => {
      const phase = reducedMotion ? .35 + i * .21 : (time * .63 + i / 3) % 1;
      ring.scale.setScalar(.3 + phase * 1.7);
      ring.visible = spellFade > 0;
      ring.material.opacity = (1 - phase) * .62 * spellFade;
    });
    if (this.embers) {
      this.embers.visible = spellFade > 0;
      this.embers.material.opacity = .64 * spellFade;
      const positions = this.embers.geometry.getAttribute('position');
      for (let i = 0; i < positions.count; i++) {
        const phase = (i / positions.count + (reducedMotion ? .14 : time * (.64 + i % 4 * .12))) % 1;
        const spread = .13 + phase * .49;
        const wind = !reducedMotion && this.kind === 'souls' && Number.isFinite(this.castUntil) ? phase * 1.35 : 0;
        positions.setXYZ(i, wind + Math.sin(i * 7.3 + phase) * spread, phase * (this.kind === 'souls' ? 2.6 : 1.7), Math.cos(i * 3.7 + phase) * spread);
      }
      positions.needsUpdate = true;
    }
    if (this.magicTarget && this.kind === 'ripples') {
      const lift = Math.min(1, (time - this.castAt) * 2.6);
      this.magicTarget.position.set(this.magicBase.x + lift * .64, this.magicBase.y + lift * (1.1 + (reducedMotion ? 0 : Math.sin(time * 3) * .17)), this.magicBase.z);
      this.magicTarget.rotation.set(lift * .26, reducedMotion ? .4 : time * .57, lift * -.25);
    }
    if (this.magicTarget && this.kind === 'fire') {
      const burn = THREE.MathUtils.smoothstep(time - this.castAt, .15, .56);
      if (burn > .18 && !this.crateScorched) this.scorchCrate();
      this.magicTarget.scale.set(.62 - .06 * burn, .62 - .21 * burn, .62 - .05 * burn);
    }
    if (this.key && !this.keyHeld) this.key.rotation.y = reducedMotion ? .5 : time * .9;
  }

  setFocus(focus: Point): void { this.focus = focus; }

  updateWard(point: Point, closed: boolean, time: number, delta: number, reducedMotion: boolean): void {
    if (!this.ward) return;
    const { rings, glow } = this.ward;
    const opacity = closed ? .68 + (reducedMotion ? 0 : Math.sin(time * 4.1) * .12) : 0;
    glow.opacity = reducedMotion ? opacity : THREE.MathUtils.lerp(glow.opacity, opacity, 1 - Math.exp(-delta * 9));
    rings.visible = glow.opacity > .01;
    rings.position.set(point.x, 0, point.z);
    if (!reducedMotion) rings.rotation.y = time * .84;
  }

  showNearbyExit(index: number, locked: number): void {
    this.exits.forEach((ring, i) => {
      ring.visible = i !== locked;
      ring.material.opacity = i === index ? .95 : .70;
      ring.scale.setScalar(i === index ? 1.19 : 1);
    });
  }

  setDestination(point?: Point): void {
    this.destination.visible = Boolean(point);
    if (point) this.destination.position.set(point.x, .08, point.z);
  }

  get mapPosition(): Point | undefined { return this.map?.floor; }

  liftMap(hand: THREE.Vector3, heading: number, amount: number): void {
    if (!this.map) return;
    const { floor, sheet } = this.map;
    sheet.position.lerpVectors(floor, hand, amount);
    sheet.rotation.set(-.65 * amount, heading * amount, -.22 * amount);
  }

  holdKey(hand: THREE.Vector3, amount: number): void {
    if (!this.key || !this.keyStart) return;
    this.key.position.lerpVectors(this.keyStart, hand, amount);
    this.key.rotation.set(.6 * amount, this.key.rotation.y, -.34 * amount);
    this.key.scale.setScalar(THREE.MathUtils.lerp(.78, .55, amount));
    this.keyHeld = amount === 1;
  }

  nearbyFire(point: Point): number {
    const distance = this.torches.reduce((nearest, { flame }) => Math.min(nearest, Math.hypot(point.x - flame.position.x, point.z - flame.position.z)), 6);
    return 1 - distance / 6;
  }

  dispose(): void {
    this.object.removeFromParent();
    this.resources.forEach((resource) => resource.dispose());
  }
}
