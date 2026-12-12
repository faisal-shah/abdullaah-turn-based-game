import type { LevelId } from './levels';

export type Character = 'player' | 'mage' | 'guard' | 'hooded' | 'skeleton';
type Encounter = { kind: 'interact' | 'duel' | 'spell'; label: string; result?: string; required?: boolean };
export interface SceneStage {
  level: LevelId;
  location?: string;
  character?: Character;
  encounter?: Encounter;
  effect?: 'fire' | 'ripples' | 'summon' | 'souls' | 'loop';
  fatal?: boolean;
}

const mage = (label: string, result: string): Encounter => ({ kind: 'interact', label, result });
const duel = (label: string, required = false): Encounter => ({ kind: 'duel', label, required });

export const stages: Record<number, SceneStage> = {
  1: { level: 'cell', character: 'mage', encounter: mage('Speak to Imral', 'Imral waits for your answer.') },
  2: { level: 'cell', encounter: mage('Inspect the keys', 'Imral has not noticed the keys.') },
  3: { level: 'cell', character: 'mage', encounter: mage('Speak to Imral', 'He asks you to prove yourself.') },
  4: { level: 'cell', character: 'mage', encounter: mage('Speak to Imral', 'He offers to teach you.') },
  5: { level: 'corridors', location: 'The cell corridor', encounter: mage('Inspect the fork', 'The wizard’s footsteps fade beyond the archway.') },
  6: { level: 'cell', character: 'mage' },
  7: { level: 'yard', character: 'guard', encounter: duel('Practice sparring', true) },
  8: { level: 'yard', character: 'mage', encounter: duel('Spar with Imral') },
  9: { level: 'school', character: 'mage', encounter: { kind: 'spell', label: 'Speak a word of magic' } },
  10: { level: 'castle', character: 'guard' },
  11: { level: 'library', character: 'mage' },
  12: { level: 'corridors', character: 'skeleton', encounter: mage('Inspect the book', 'A stained journal lies beside the skeleton.') },
  13: { level: 'cell', character: 'mage' },
  14: { level: 'cell', character: 'mage' },
  15: { level: 'yard', character: 'guard', fatal: true },
  16: { level: 'yard', location: 'The temple trail', character: 'mage', encounter: duel('Practice your stance') },
  17: { level: 'castle', character: 'hooded' },
  18: { level: 'castle', character: 'guard', fatal: true },
  19: { level: 'school', character: 'guard', effect: 'fire' },
  20: { level: 'school', character: 'mage', effect: 'ripples' },
  21: { level: 'wilds', location: 'The ruin beyond the left door', character: 'skeleton', encounter: mage('Inspect the map', 'A map is pinned to the ground.') },
  22: { level: 'castle', location: 'The public arena', character: 'guard' },
  23: { level: 'library', character: 'hooded' },
  24: { level: 'library', character: 'mage', fatal: true },
  25: { level: 'corridors', character: 'skeleton', encounter: mage('Examine the journal', 'The last lines are stained with blood.') },
  26: { level: 'village', character: 'guard' },
  27: { level: 'castle', location: 'The executioner’s court', character: 'hooded' },
  28: { level: 'cell', character: 'mage', fatal: true },
  29: { level: 'yard', location: 'The temple', character: 'mage', encounter: duel('Face the temple challenger', true) },
  30: { level: 'yard', location: 'The temple trail', character: 'mage', fatal: true },
  31: { level: 'castle', location: 'The Guild’s tower', character: 'mage' },
  32: { level: 'castle', character: 'guard', fatal: true },
  33: { level: 'school', character: 'mage' },
  34: { level: 'school', fatal: true },
  35: { level: 'wilds', encounter: mage('Check the map', 'The map bears the name “No-name.”') },
  36: { level: 'wilds', character: 'skeleton', fatal: true },
  37: { level: 'village', character: 'hooded' },
  38: { level: 'castle', character: 'mage', effect: 'loop' },
  39: { level: 'battlefield', location: 'The fort of Goron', character: 'guard', fatal: true },
  40: { level: 'battlefield', location: 'The tombs of Alden', character: 'skeleton', effect: 'souls', fatal: true },
  41: { level: 'battlefield', character: 'hooded', fatal: true },
  42: { level: 'keep', character: 'guard', effect: 'souls' },
  43: { level: 'keep', character: 'skeleton', effect: 'summon', fatal: true },
  44: { level: 'enemy-castle', character: 'guard', encounter: duel('Duel the general', true) },
  45: { level: 'enemy-castle', character: 'guard', fatal: true },
  46: { level: 'keep', character: 'guard', encounter: duel('Duel the Warlord') },
  47: { level: 'keep', character: 'mage', effect: 'summon' },
  48: { level: 'wilds', location: 'The road to the Black Keep', character: 'hooded' },
};
