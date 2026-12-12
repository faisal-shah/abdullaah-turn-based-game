import * as THREE from 'three';
import type { Level, Theme } from './levels';

interface Palette { ground: number; path: number; horizon: number; sky: number; clouds: number; hill: number }

const palettes: Partial<Record<Theme, Palette>> = {
  yard: { ground: 0x586444, path: 0x837757, horizon: 0xb2946e, sky: 0x3f6166, clouds: 0xccb78d, hill: 0x43564a },
  wilds: { ground: 0x8c614a, path: 0xa38058, horizon: 0xcd966a, sky: 0x604e53, clouds: 0xe3bf9b, hill: 0x725347 },
  village: { ground: 0x706243, path: 0xa59068, horizon: 0xe4a46a, sky: 0x716165, clouds: 0xf5c695, hill: 0x615347 },
  battlefield: { ground: 0x505855, path: 0x70726a, horizon: 0x778c94, sky: 0x353f56, clouds: 0xa5b3b2, hill: 0x3c4a4c },
  tower: { ground: 0x5b6270, path: 0x9a91a1, horizon: 0xd59891, sky: 0x536b9d, clouds: 0xe3b8aa, hill: 0x655b7b },
};

function noise(x: number, z: number): number {
  const value = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return value - Math.floor(value);
}

function terrain(level: Level, palette: Palette): THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial> {
  const positions: number[] = [];
  const colors: number[] = [];
  const step = .86;
  const columns = 38;
  const rows = 36;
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
    color.copy(ground).lerp(road, roadMix * .88).multiplyScalar(.86 + noise(x * .4, z * .4) * .23);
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

function backdrop(palette: Palette): THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial> {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      sky: { value: new THREE.Color(palette.sky) }, horizon: { value: new THREE.Color(palette.horizon) },
      clouds: { value: new THREE.Color(palette.clouds) },
    },
    vertexShader: `varying vec3 facing;
      void main() { facing = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `uniform vec3 sky;
      uniform vec3 horizon;
      uniform vec3 clouds;
      varying vec3 facing;
      void main() {
        vec3 direction = normalize(facing);
        float up = direction.y;
        vec3 color = mix(horizon, sky, smoothstep(-.43, .45, up));
        float light = max(0., dot(direction, normalize(vec3(-.47, -.12, -.72))));
        color += clouds * pow(light, 12.) * .12;
        float band = sin(up * 42. + direction.x * 4. + sin(direction.z * 12.));
        float veil = smoothstep(.56, .9, band) * smoothstep(-.69, -.25, up) * (1. - smoothstep(-.07, .45, up));
        color = mix(color, clouds, veil * .16);
        gl_FragColor = vec4(color, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide, depthWrite: false,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(48, 24, 16), material);
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  return sky;
}

function ridge(palette: Palette): THREE.InstancedMesh<THREE.DodecahedronGeometry, THREE.MeshLambertMaterial> {
  const rock = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshLambertMaterial(), 26);
  const color = new THREE.Color();
  const transform = new THREE.Object3D();
  for (let i = 0; i < rock.count; i++) {
    const front = i < 13;
    const index = i % 13;
    const variation = noise(index, front ? 18 : 34);
    transform.position.set(-28 + index * 3.5, front ? -.85 : -.60, (front ? -15 : -24) - noise(index, 12) * 4);
    transform.rotation.set(.2, index * .73, (variation - .5) * .42);
    transform.scale.set((front ? 4 : 5.7) + variation * 2.1, (front ? 1.8 : 3.9) + variation * 3.1, front ? 4.2 : 5.1);
    transform.updateMatrix();
    rock.setMatrixAt(i, transform.matrix);
    color.setHex(palette.hill).lerp(new THREE.Color(palette.horizon), (front ? .07 : .22) + variation * .09);
    rock.setColorAt(i, color);
  }
  return rock;
}

export function landscape(level: Level) {
  const palette = palettes[level.theme];
  if (!palette) return [];
  const horizons = [backdrop(palette), ridge(palette)];
  return level.theme === 'tower' ? horizons : [...horizons, terrain(level, palette)];
}
