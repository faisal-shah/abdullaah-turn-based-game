import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseStory } from '../scripts/build-story';
import { choose, discoverEnding, followLoop, getScene, loadProgress, restart, retry, saveProgress, sceneOf, scenes, startProgress, totalEndings, type Progress } from '../src/story';

const source = readFileSync(new URL('../notes/completed-story.md', import.meta.url), 'utf8');

describe('canonical story', () => {
  it('generates a scene for each heading and preserves the journal and ending quotes', () => {
    expect(scenes.length).toBe([...source.matchAll(/^## Scene \d+/gm)].length);
    expect(scenes).toEqual(JSON.parse(JSON.stringify(parseStory(source))));
    const journal = getScene(25)!.blocks.find(({ kind }) => kind === 'quote');
    expect(journal?.paragraphs).toHaveLength(4);
    expect(getScene(30)!.blocks.at(-1)?.attribution).toBe('— Sun Tzu');
    expect(getScene(38)?.loopTo).toBe(1);
    expect(() => parseStory(source.replace('→ Scene 2', '→ Scene 98'))).toThrow('missing scene 98');
  });

  it('walks every scene and every ending through real player choices', () => {
    const pending = [startProgress()];
    const reached = new Set<number>();
    const discovered = new Set<number>();
    while (pending.length) {
      const path = pending.shift()!;
      const scene = sceneOf(path);
      if (reached.has(scene.id)) continue;
      reached.add(scene.id);
      expect(scene.choices.length === 0).toBe(scene.ending);
      for (const id of path.endings) discovered.add(id);
      scene.choices.forEach((_, index) => pending.push(choose(path, index)));
    }
    expect(reached.size).toBe(48);
    expect(discovered.size).toBe(totalEndings);
  });

  it('retries, restarts and follows the authored loop while keeping ending discoveries', () => {
    const ending = [0, 0, 1, 0, 1].reduce((progress, index) => choose(progress, index), startProgress());
    expect(sceneOf(ending).id).toBe(38);
    expect(sceneOf(retry(ending)).id).toBe(25);
    expect(choose(retry(ending), 1).endings).toEqual([38]);
    const loop = followLoop(ending);
    expect(loop).toEqual({ version: 1, path: [1], endings: [38], memories: [25, 38], loops: 1 });
    expect(restart(ending)).toEqual({ ...loop, loops: 0 });
  });
});

describe('browser storage', () => {
  function storage(initial?: string) {
    let data = initial ?? null;
    return {
      getItem: () => data,
      setItem: (_key: string, value: string) => { data = value; },
      removeItem: () => { data = null; },
    };
  }

  it('round trips progress', () => {
    const browser = storage();
    const progress = choose(choose(startProgress(), 0), 0);
    expect(saveProgress(browser, progress)).toBe(true);
    expect(loadProgress(browser)).toEqual(progress);
  });

  it('can defer an ending until its encounter is complete', () => {
    const approach = choose(startProgress(48), 0, { deferEnding: true });
    expect(sceneOf(approach).id).toBe(42);
    expect(approach.endings).toEqual([]);
    const completed = discoverEnding(approach);
    expect(completed.endings).toEqual([42]);
    expect(discoverEnding(completed)).toBe(completed);
  });

  it('recovers memories from a save made before the journal tracked them', () => {
    const progress = [2, 0].reduce((previous, index) => choose(previous, index), startProgress());
    const { memories, ...earlierSave } = progress;
    expect(memories).toEqual([9]);
    expect(loadProgress(storage(JSON.stringify(earlierSave)))).toEqual(progress);
  });

  it('discards corrupt, incompatible or disconnected paths', () => {
    const impossible: Progress = { ...startProgress(), path: [1, 38] };
    for (const raw of ['null', '{oops', JSON.stringify(impossible), JSON.stringify({ ...startProgress(), version: 0 })]) {
      const browser = storage(raw);
      expect(loadProgress(browser)).toEqual(startProgress());
      expect(browser.getItem()).toBeNull();
    }
  });

  it('allows play when the browser blocks storage', () => {
    const denied = () => { throw new Error('Storage denied'); };
    const browser = { getItem: denied, setItem: denied, removeItem: denied };
    expect(loadProgress(browser)).toEqual(startProgress());
    expect(saveProgress(browser, startProgress())).toBe(false);
  });
});
