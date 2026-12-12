import levels from './data/levels.json';

export type LevelId = keyof typeof levels;
export type Theme = 'dungeon' | 'library' | 'yard' | 'temple' | 'school' | 'castle' | 'tower' | 'wilds' | 'village' | 'battlefield' | 'keep' | 'enemy';
export interface Point { x: number; z: number }
export interface Tile extends Point { piece: string; row: number; col: number }
export interface Level {
  name: string;
  theme: Theme;
  tiles: Tile[];
  spawn: Point;
  focus: Point;
  width: number;
  depth: number;
}

export const tileSize = 2;
export const pieces = '#agtbdsujcfr^Hmwvo!@.';
export const levelIds = Object.keys(levels) as LevelId[];
const solid = '#bdsujcfr^Hmwvo';

export function loadLevel(id: LevelId): Level {
  const { name, theme, map } = levels[id];
  const width = map[0].length;
  const depth = map.length;
  const tiles = map.flatMap((row, rowIndex) => [...row].map((piece, col) => ({
    piece, row: rowIndex, col,
    x: (col - (width - 1) / 2) * tileSize,
    z: (rowIndex - (depth - 1) / 2) * tileSize,
  })));
  return {
    name, theme: theme as Theme, tiles,
    spawn: tiles.find(({ piece }) => piece === '@')!,
    focus: tiles.find(({ piece }) => piece === '!')!,
    width: width * tileSize, depth: depth * tileSize,
  };
}

export function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

export function isSolid(tile: Tile, level: Level): boolean {
  return solid.includes(tile.piece) || (tile.piece === 'g' && tile.row === 0)
    || (tile.row === 0 && level.theme !== 'wilds' && level.theme !== 'village' && tile.piece === 't');
}

export function canOccupy(level: Level, { x, z }: Point, radius = .34): boolean {
  if (Math.abs(x) + radius > level.width / 2 - .12 || Math.abs(z) + radius > level.depth / 2 - .12) return false;
  return !level.tiles.some((tile) => {
    if (!isSolid(tile, level)) return false;
    const half = '#^H'.includes(tile.piece) || tile.row === 0 ? 1 : .56;
    const dx = Math.max(Math.abs(x - tile.x) - half, 0);
    const dz = Math.max(Math.abs(z - tile.z) - half, 0);
    return dx * dx + dz * dz < radius * radius;
  });
}

export function pathTo(level: Level, start: Point, destination: Point): Point[] | undefined {
  const grid = level.tiles.filter((tile) => canOccupy(level, tile));
  const nearest = grid.reduce((best, tile) => distance(tile, start) < distance(best, start) ? tile : best);
  const end = grid.reduce((best, tile) => distance(tile, destination) < distance(best, destination) ? tile : best);
  const todo = [nearest];
  const parents = new Map<Tile, Tile | undefined>([[nearest, undefined]]);
  for (const tile of todo) {
    if (tile === end) {
      const route: Point[] = [end];
      let parent = parents.get(tile);
      while (parent) { route.push(parent); parent = parents.get(parent); }
      return route.reverse().slice(distance(nearest, start) < .25 ? 1 : 0);
    }
    for (const neighbor of grid) {
      if (parents.has(neighbor) || Math.abs(neighbor.row - tile.row) + Math.abs(neighbor.col - tile.col) !== 1) continue;
      parents.set(neighbor, tile);
      todo.push(neighbor);
    }
  }
  return undefined;
}
