import { readdirSync, existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import licenses from '../assets/LICENSES.json';
import { act, advanceDuel, beginDuel, incomingAttack, isTelegraphing } from '../src/combat';
import { canOccupy, levelIds, loadLevel, pathTo, pieces, type Point } from '../src/levels';
import { adventureChoices, stages } from '../src/scene-stage';
import { scenes } from '../src/story';

describe('level layouts', () => {
  it('places every scene and gives every level a reachable focus and exit', () => {
    expect(Object.keys(stages).map(Number)).toEqual(scenes.map(({ id }) => id));
    for (const id of levelIds) {
      const level = loadLevel(id);
      expect(level.tiles.every(({ piece }) => pieces.includes(piece))).toBe(true);
      expect(level.tiles.filter(({ piece }) => piece === '@')).toHaveLength(1);
      expect(level.tiles.filter(({ piece }) => piece === '!')).toHaveLength(1);
      const open = [level.spawn];
      const visited = new Set<string>();
      const key = ({ x, z }: Point) => `${x}:${z}`;
      while (open.length) {
        const point = open.pop()!;
        if (visited.has(key(point)) || !canOccupy(level, point)) continue;
        visited.add(key(point));
        open.push({ x: point.x + 2, z: point.z }, { x: point.x - 2, z: point.z },
          { x: point.x, z: point.z + 2 }, { x: point.x, z: point.z - 2 });
      }
      expect(visited.has(key(level.focus)), `${id} focus`).toBe(true);
      const route = pathTo(level, level.spawn, level.focus);
      expect(route?.at(-1)).toEqual(level.focus);
      expect(route?.every((point) => canOccupy(level, point))).toBe(true);
      expect(level.tiles.some((tile) => tile.piece === 'a' && visited.has(key(tile))
        || tile.piece === '.' && visited.has(key(tile)) && (tile.row === 0 || tile.col === 0)), `${id} exit`).toBe(true);
    }
  });

  it('connects world markers to reachable locations and authored choices', () => {
    for (const scene of scenes) {
      const stage = stages[scene.id];
      const level = loadLevel(stage.level);
      const labels = adventureChoices[scene.id];
      if (labels) expect(labels, `Scene ${scene.id}`).toHaveLength(scene.choices.length);
      const markers: { point: Point; choice: number; label: string }[] = [...(stage.exits ?? [])];
      if (stage.encounter?.kind === 'choice') markers.push({ ...stage.encounter, point: stage.encounter.point ?? level.focus });
      for (const { point, choice, label } of markers) {
        const name = `Scene ${scene.id}: ${label}`;
        expect(scene.choices[choice], name).toBeDefined();
        expect(canOccupy(level, point), name).toBe(true);
        expect(pathTo(level, level.spawn, point), name).toBeDefined();
      }
      for (const { point, threshold, label } of stage.exits ?? []) {
        expect(canOccupy(level, threshold), label).toBe(true);
        expect(pathTo(level, point, threshold), label).toBeDefined();
      }
      if (stage.counterweight) {
        const { weight, plate, gate, unlockChoice } = stage.counterweight;
        expect(pathTo(level, level.spawn, weight)).toBeDefined();
        expect(pathTo(level, weight, plate)).toBeDefined();
        expect(level.tiles.some((tile) => tile.piece === 'a' && tile.x === gate.x && tile.z === gate.z)).toBe(true);
        expect(stage.exits?.some((exit) => exit.choice === unlockChoice)).toBe(true);
        expect(stage.exits?.some((exit) => exit.choice !== unlockChoice)).toBe(true);
      }
    }
  });
});

describe('duels', () => {
  it('telegraphs, parries in the timing window and gives a heavy follow-up', () => {
    const duel = beginDuel(0);
    expect(isTelegraphing(duel, 1.25)).toBe(true);
    const parry = act(duel, 'parry', 1.62, 1.5);
    const deflect = advanceDuel(parry, 1.75, 1.5);
    expect(deflect.feedback).toBe('deflect');
    expect(act(deflect, 'strike', 1.76, 1.5).enemyHealth).toBe(2);
    expect(advanceDuel(act(duel, 'parry', 1.2, 1.5), 1.75, 1.5).health).toBe(2);
  });

  it('checks range, dodge, cooldown and the third hit', () => {
    const duel = beginDuel(0);
    expect(act(duel, 'strike', .1, 3).feedback).toBe('miss');
    expect(advanceDuel(act(duel, 'dodge', 1.54, 1.5), 1.75, 1.5).health).toBe(3);
    const hit = act(duel, 'strike', .1, 1.5);
    expect(act(hit, 'strike', .2, 1.5)).toBe(hit);
    const combo = act(act(hit, 'strike', .45, 1.5), 'strike', .81, 1.5);
    expect(combo.enemyHealth).toBe(1);
  });

  it('signals a heavy swing early, rewards dodging it and keeps the next attack readable', () => {
    const duel = beginDuel(0, 7, ['cleave', 'cut']);
    expect(isTelegraphing(duel, .95)).toBe(true);
    expect(act(duel, 'strike', 1.2, 1.4).feedback).toBe('guarded');
    const parry = act(duel, 'parry', 1.60, 1.4);
    expect(advanceDuel(parry, 1.75, 1.4).health).toBe(1);
    const dodge = act(duel, 'dodge', 1.55, 1.4);
    const opening = advanceDuel(dodge, 1.75, 1.95);
    expect(opening.health).toBe(3);
    expect(opening.feedback).toBe('opening');
    expect(incomingAttack(opening)).toBe('cut');
    expect(act(opening, 'strike', 1.79, 2.23).enemyHealth).toBe(4);
  });

  it('opens the ward after a parry or dodged heavy swing and closes it after a counter', () => {
    const duel = beginDuel(0, 6, ['cut', 'cleave'], true);
    const blocked = act(duel, 'strike', .3, 1.5);
    expect(blocked.feedback).toBe('guarded');
    expect(blocked.enemyHealth).toBe(6);
    const parry = advanceDuel(act(blocked, 'parry', 1.62, 1.5), 1.75, 1.5);
    const firstCounter = act(parry, 'strike', 1.8, 1.5);
    expect(firstCounter.enemyHealth).toBe(3);
    expect(act(firstCounter, 'strike', 2.2, 1.5).feedback).toBe('guarded');
    const dodge = advanceDuel(act(firstCounter, 'dodge', 3.15, 1.8), 3.31, 1.8);
    expect(act(dodge, 'strike', 3.32, 1.8).feedback).toBe('finish');
  });
});

it('records a permitted license for every bundled asset', () => {
  const files = readdirSync('public', { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile())
    .map((entry) => `${entry.parentPath.replaceAll('\\', '/').replace(/^public\//, '')}/${entry.name}`).sort();
  expect(Object.keys(licenses).sort()).toEqual(files);
  for (const asset of Object.values(licenses)) {
    expect(['CC0-1.0', 'CC-BY-4.0', 'OFL-1.1']).toContain(asset.license);
    expect(existsSync(asset.licenseFile)).toBe(true);
  }
});
