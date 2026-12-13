import * as THREE from 'three';
import type { Level, Theme } from './levels';

interface Palette { ground: number; path: number; horizon: number; sky: number; clouds: number; hill: number; sunlight: number }

const palettes: Partial<Record<Theme, Palette>> = {
  yard: { ground: 0x586444, path: 0x837757, horizon: 0xc4b58c, sky: 0x426781, clouds: 0xf0d9b3, hill: 0x405750, sunlight: 0xffe4b0 },
  wilds: { ground: 0x8c614a, path: 0xa38058, horizon: 0xde9a68, sky: 0x635f82, clouds: 0xf4c496, hill: 0x725347, sunlight: 0xffbd84 },
  village: { ground: 0x706243, path: 0xa59068, horizon: 0xefad76, sky: 0x534e80, clouds: 0xf7cbaf, hill: 0x615068, sunlight: 0xffcf88 },
  battlefield: { ground: 0x505855, path: 0x70726a, horizon: 0x91a0aa, sky: 0x35455e, clouds: 0x9ca8b5, hill: 0x3c4a4c, sunlight: 0xb8c6cf },
  tower: { ground: 0x5b6270, path: 0x9a91a1, horizon: 0xe0a191, sky: 0x4a6099, clouds: 0xf2baac, hill: 0x62547a, sunlight: 0xffd0a4 },
};

const keepRoad: Palette = {
  ground: 0x705567, path: 0x9b775d, horizon: 0xd49a88, sky: 0x343459,
  clouds: 0xcaa2b5, hill: 0x594457, sunlight: 0xe5a37c,
};

const aldenAtNight: Palette = {
  ground: 0x4d5971, path: 0x788198, horizon: 0x8797b3, sky: 0x202944,
  clouds: 0xa2a9bf, hill: 0x495770, sunlight: 0xe1e9f6,
};

function noise(x: number, z: number): number {
  const value = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return value - Math.floor(value);
}

function terrain(level: Level, palette: Palette, fork: boolean): THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial> {
  const positions: number[] = [];
  const colors: number[] = [];
  const step = .96;
  const columns = 54;
  const rows = 48;
  const originX = -columns * step / 2;
  const originZ = -rows * step + level.depth / 2 + 5;
  const ground = new THREE.Color(palette.ground);
  const road = new THREE.Color(palette.path);
  const color = new THREE.Color();
  const vertices = Array.from({ length: (rows + 1) * (columns + 1) }, (_, i) => {
    const c = i % (columns + 1);
    const r = Math.floor(i / (columns + 1));
    const x = originX + (c + (noise(c, r) - .5) * .53) * step;
    const z = originZ + (r + (noise(r + 8, c) - .5) * .53) * step;
    const outside = Math.max(0, Math.abs(x) - level.width * .43, Math.abs(z) - level.depth * .43);
    const y = Math.min(outside * .12, .85) * (Math.sin(x * .55) * Math.cos(z * .31) + .25) + (noise(c + 4, r + 9) - .5) * .035 - .02;
    return new THREE.Vector3(x, y, z);
  });
  function triangle(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3): void {
    const x = (a.x + b.x + c.x) / 3;
    const z = (a.z + b.z + c.z) / 3;
    const corridor = Math.abs(x - Math.sin(z * .32) * 1.55);
    const roadMix = 1 - THREE.MathUtils.smoothstep(corridor + noise(x, z) * .64, .65, 2.1);
    const sideTrack = fork
      ? (1 - THREE.MathUtils.smoothstep(Math.abs(z - 3.85) + noise(z, x) * .35, .45, 1.42)) * THREE.MathUtils.smoothstep(x, .1, 2.1)
      : 0;
    color.copy(ground).lerp(road, Math.max(roadMix, sideTrack) * .88).multiplyScalar(.86 + noise(x * .4, z * .4) * .23);
    for (const vertex of [a, b, c]) {
      positions.push(vertex.x, vertex.y, vertex.z);
      colors.push(color.r, color.g, color.b);
    }
  }
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < columns; c++) {
      const i = r * (columns + 1) + c;
      const second = i + columns + 1;
      triangle(vertices[i], vertices[second], vertices[i + 1]);
      triangle(vertices[i + 1], vertices[second], vertices[second + 1]);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true }));
}

function backdrop(palette: Palette, night: boolean): THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial> {
  const lightDirection = night ? new THREE.Vector3(-.29, .09, -.95) : new THREE.Vector3(-.60, .055, -.78);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      sky: { value: new THREE.Color(palette.sky) }, horizon: { value: new THREE.Color(palette.horizon) },
      clouds: { value: new THREE.Color(palette.clouds) }, sunlight: { value: new THREE.Color(palette.sunlight) },
      lightDirection: { value: lightDirection.normalize() },
      night: { value: night ? 1 : 0 },
    },
    vertexShader: `varying vec3 facing;
      void main() { facing = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `uniform vec3 sky;
      uniform vec3 horizon;
      uniform vec3 clouds;
      uniform vec3 sunlight;
      uniform vec3 lightDirection;
      uniform float night;
      varying vec3 facing;
      float cloudBand(float azimuth, float height, float center, float phase) {
        float wave = sin(azimuth * 7. + phase) * .018 + sin(azimuth * 17. - phase) * .008;
        float ribbon = 1. - smoothstep(.009, .033, abs(height - center - wave));
        return ribbon * smoothstep(-.18, .94, sin(azimuth * 4. + phase));
      }
      void main() {
        vec3 direction = normalize(facing);
        float up = direction.y;
        float azimuth = atan(direction.x, -direction.z);
        vec3 color = mix(horizon, sky, smoothstep(-.13, .31, up));
        float light = max(0., dot(direction, lightDirection));
        color = mix(color, sunlight, pow(light, mix(19., 59., night)) * .42);
        if (night > .5) {
          vec2 grid = vec2(azimuth * 121., up * 126.);
          float seed = fract(sin(dot(floor(grid), vec2(127.1, 311.7))) * 43758.5453);
          float point = 1. - smoothstep(.025, .125, length(fract(grid) - .5));
          color += sunlight * point * smoothstep(.971, .999, seed) * smoothstep(.045, .145, up);
        }
        float bands = (cloudBand(azimuth, up, .085, 2.) * .30 + cloudBand(azimuth, up, .164, 3.1) * .23) * mix(1., .5, night);
        color = mix(color, clouds, bands);
        float disc = smoothstep(mix(.99935, .99896, night), mix(.99970, .99931, night), light);
        color = mix(color, sunlight * mix(1.9, 1.24, night), disc * .86);
        gl_FragColor = vec4(color, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide, depthWrite: false,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(61, 24, 16), material);
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  return sky;
}

function ridge(palette: Palette, layer: number): THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> {
  const positions: number[] = [];
  const colors: number[] = [];
  const hills = new THREE.Color(palette.hill).lerp(new THREE.Color(palette.horizon), .14 + layer * .20);
  const color = new THREE.Color();
  const z = -24 - layer * 7.5;
  const crest = Array.from({ length: 38 }, (_, i) => {
    const peak = Math.pow(Math.abs(Math.sin(i * .26 + layer * 1.2)), 1.7);
    const height = 1.05 + peak * (2.5 + layer) + noise(i, layer + 22) * 1.9;
    return new THREE.Vector3(-62 + i * 3.1, height, z - noise(i, layer) * 3.2);
  });
  const slope = crest.map((p, i) => new THREE.Vector3(p.x + (noise(i, layer + 13) - .5) * 3, p.y * .41, p.z + 3.8));
  const foot = crest.map((p) => new THREE.Vector3(p.x, -1.4, z + 7.6));
  function face(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, tone: number): void {
    color.copy(hills).multiplyScalar(tone);
    for (const vertex of [a, b, c]) {
      positions.push(vertex.x, vertex.y, vertex.z);
      colors.push(color.r, color.g, color.b);
    }
  }
  for (let i = 0; i < crest.length - 1; i++) {
    const next = i + 1;
    const contrast = (noise(i, layer + 7) - .5) * .17;
    face(slope[i], slope[next], crest[i], .84 + contrast);
    face(slope[next], crest[next], crest[i], 1.06 + contrast);
    face(foot[i], foot[next], slope[i], .68 + contrast);
    face(foot[next], slope[next], slope[i], .76 + contrast);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true }));
}

function treeLine(level: Level, palette: Palette): THREE.InstancedMesh<THREE.ConeGeometry, THREE.MeshLambertMaterial> {
  const trees = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 6), new THREE.MeshLambertMaterial(), 66);
  const transform = new THREE.Object3D();
  const color = new THREE.Color();
  for (let i = 0; i < trees.count; i++) {
    const band = Math.floor(i / 22);
    const variation = noise(i, 5);
    const height = 1.8 + variation * 2.7;
    transform.position.set((i % 22 - 11) * 2.25 + noise(i, 9) * 1.8, height * .49, -level.depth / 2 - 3.8 - band * 3.7 - noise(i, 15) * 2);
    transform.rotation.y = variation * Math.PI;
    transform.scale.set(.63 + variation * .68, height, .59 + variation * .67);
    transform.updateMatrix();
    trees.setMatrixAt(i, transform.matrix);
    color.setHex(palette.hill).multiplyScalar(.75 + variation * .29);
    trees.setColorAt(i, color);
  }
  return trees;
}

function keepSilhouette(): THREE.InstancedMesh<THREE.BoxGeometry, THREE.MeshBasicMaterial> {
  const keep = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial({ fog: false }), 44);
  const transform = new THREE.Object3D();
  const color = new THREE.Color();
  let index = 0;
  const block = (x: number, y: number, z: number, width: number, height: number, depth: number, tint: number) => {
    transform.position.set(x - 15.5, y - .45, z - 31);
    transform.scale.set(width, height, depth);
    transform.updateMatrix();
    keep.setMatrixAt(index, transform.matrix);
    keep.setColorAt(index++, color.setHex(tint));
  };
  const stone = 0x413745;
  block(0, 2.15, .6, 11, 4.3, 4, 0x534251);
  block(-.4, 3.6, -1.1, 5.5, 4.8, 2.2, stone);
  for (const [x, z, height] of [[-4.1, 1.5, 6.65], [0, -1.8, 8.7], [4.25, 1.15, 5.95]]) {
    block(x, height / 2, z, 1.62, height, 1.72, stone);
    block(x, height - .16, z, 1.89, .30, 1.88, 0x4d3d4e);
    for (const side of [-1, 1]) {
      block(x + side * .62, height + .2, z + .6, .42, .65, .52, stone);
      block(x + side * .62, height + .2, z - .6, .42, .65, .52, stone);
    }
    block(x, height - 1.14, z + .872, .17, .47, .025, 0xd59b68);
  }
  for (let x = -3.1; x <= 3.2; x += .88) block(x, 4.45, 2.39, .42, .48, .42, 0x534251);
  block(.48, 1.12, 2.62, 1.10, 2.2, .06, 0x352e3a);
  keep.count = index;
  return keep;
}

export function landscape(level: Level, sceneId: number) {
  const roadToKeep = sceneId === 48;
  const night = sceneId === 40;
  const palette = roadToKeep ? keepRoad : night ? aldenAtNight : palettes[level.theme];
  if (!palette) return [];
  const horizons = [backdrop(palette, night), ridge(palette, 2), ridge(palette, 1), ridge(palette, 0)];
  const ground = terrain(level, palette, sceneId === 35);
  if (level.theme === 'tower') ground.position.y = -9;
  if (roadToKeep) return [...horizons, ground, keepSilhouette()];
  return level.theme === 'yard' || level.theme === 'village' ? [...horizons, ground, treeLine(level, palette)] : [...horizons, ground];
}
