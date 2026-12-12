import data from './data/story.json';
import type { Scene } from './story-types';

export const scenes: readonly Scene[] = data as Scene[];
const byId = new Map(scenes.map((scene) => [scene.id, scene]));
const storageKey = 'abdullaah-turn-based-game.save';

export interface Progress {
  version: 1;
  path: number[];
  endings: number[];
  memories: number[];
  loops: number;
}

export const memoryNotes: Readonly<Record<number, string>> = {
  9: 'The words of magic', 25: 'The bloodstained journal', 29: 'The face in the temple',
  37: 'The village', 38: 'The man with one good eye', 44: 'The ledger',
};

export const getScene = (id: number) => byId.get(id);
export const sceneOf = (progress: Progress) => byId.get(progress.path.at(-1)!)!;
export const totalEndings = scenes.filter(({ ending }) => ending).length;

export function startProgress(scene = 1): Progress {
  return { version: 1, path: [scene], endings: [], memories: memoryNotes[scene] ? [scene] : [], loops: 0 };
}

export function choose(progress: Progress, index: number, options?: { deferEnding: boolean }): Progress {
  const choice = sceneOf(progress).choices[index];
  if (!choice) return progress;
  const target = byId.get(choice.target)!;
  const memories = memoryNotes[target.id] && !progress.memories.includes(target.id)
    ? [...progress.memories, target.id] : progress.memories;
  const next = { ...progress, path: [...progress.path, target.id], memories };
  return options?.deferEnding ? next : discoverEnding(next);
}

export function discoverEnding(progress: Progress): Progress {
  const scene = sceneOf(progress);
  if (!scene.ending || progress.endings.includes(scene.id)) return progress;
  return { ...progress, endings: [...progress.endings, scene.id] };
}

export function retry(progress: Progress): Progress {
  if (progress.path.length === 1) return progress;
  return { ...progress, path: progress.path.slice(0, -1) };
}

export function restart(progress: Progress): Progress {
  return { ...progress, path: [1] };
}

export function followLoop(progress: Progress): Progress {
  const { loopTo } = sceneOf(progress);
  return loopTo === null ? progress : { ...progress, path: [loopTo], loops: progress.loops + 1 };
}

export function loadProgress(storage: Pick<Storage, 'getItem' | 'removeItem'>): Progress {
  try {
    const raw = storage.getItem(storageKey);
    if (raw === null) return startProgress();
    const saved = JSON.parse(raw) as Partial<Progress> | null;
    if (saved && saved.version === 1 && Array.isArray(saved.path) && saved.path[0] === 1
      && saved.path.length <= scenes.length
      && saved.path.every((id, index, path) => byId.has(id) && (index === 0
        || byId.get(path[index - 1])?.choices.some(({ target }) => target === id)))
      && Array.isArray(saved.endings) && saved.endings.every((id) => byId.get(id)?.ending)
      && (saved.memories === undefined || Array.isArray(saved.memories) && saved.memories.every((id) => typeof id === 'number' && memoryNotes[id]))
      && Number.isSafeInteger(saved.loops) && saved.loops! >= 0) {
      const memories = new Set([...(saved.memories ?? []), ...saved.path.filter((id) => memoryNotes[id])]);
      return { version: 1, path: saved.path, endings: [...new Set(saved.endings)], memories: [...memories], loops: saved.loops! };
    }
  } catch {
    // A corrupt or blocked save should never stop the game from opening.
  }
  try { storage.removeItem(storageKey); } catch { /* Browser storage can be disabled. */ }
  return startProgress();
}

export function saveProgress(storage: Pick<Storage, 'setItem'>, progress: Progress): boolean {
  try {
    storage.setItem(storageKey, JSON.stringify(progress));
    return true;
  } catch {
    return false;
  }
}
