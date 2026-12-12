export type DuelAction = 'strike' | 'parry' | 'dodge';
export type DuelFeedback = 'ready' | 'strike' | 'miss' | 'parry' | 'dodge' | 'deflect' | 'evade' | 'hit' | 'finish' | 'fall';

export interface Duel {
  health: number;
  enemyHealth: number;
  nextAttack: number;
  parryUntil: number;
  dodgeUntil: number;
  actionAt: number;
  lastStrike: number;
  combo: number;
  heavy: boolean;
  feedback: DuelFeedback;
}

export const telegraphDuration = .64;
export const parryDuration = .25;
export const strikeRange = 2.1;

export function beginDuel(now: number, enemyHealth = 5): Duel {
  return {
    health: 3, enemyHealth, nextAttack: now + 1.75, parryUntil: 0,
    dodgeUntil: 0, actionAt: now, lastStrike: -Infinity, combo: 0,
    heavy: false, feedback: 'ready',
  };
}

export function isFinished(duel: Duel): boolean {
  return duel.health === 0 || duel.enemyHealth === 0;
}

export function isTelegraphing(duel: Duel, now: number): boolean {
  return !isFinished(duel) && duel.nextAttack - now <= telegraphDuration;
}

export function act(duel: Duel, action: DuelAction, now: number, distance: number): Duel {
  if (isFinished(duel) || now < duel.actionAt) return duel;
  if (action === 'parry') return { ...duel, parryUntil: now + parryDuration, actionAt: now + .27, feedback: 'parry' };
  if (action === 'dodge') return { ...duel, dodgeUntil: now + .36, actionAt: now + .38, feedback: 'dodge' };
  if (distance > strikeRange) return { ...duel, actionAt: now + .29, feedback: 'miss' };
  const combo = now - duel.lastStrike < .88 ? duel.combo % 3 + 1 : 1;
  const enemyHealth = Math.max(0, duel.enemyHealth - (duel.heavy ? 3 : combo === 3 ? 2 : 1));
  return {
    ...duel, enemyHealth, actionAt: now + .31, lastStrike: now, combo,
    heavy: false, feedback: enemyHealth === 0 ? 'finish' : 'strike',
  };
}

export function advanceDuel(duel: Duel, now: number, distance: number): Duel {
  if (isFinished(duel) || now < duel.nextAttack) return duel;
  const state = { ...duel, nextAttack: now + 1.55 };
  if (distance > strikeRange || duel.dodgeUntil >= now) return { ...state, feedback: 'evade' };
  if (duel.parryUntil >= now) return { ...state, heavy: true, actionAt: now, feedback: 'deflect' };
  const health = duel.health - 1;
  return { ...state, health, combo: 0, feedback: health === 0 ? 'fall' : 'hit' };
}
