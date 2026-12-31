// The way in: how an exercise is done, by its id.

import { Move } from './move';

/** Null for an exercise the library doesn't have: one you added yourself. */
export function moveFor(exerciseId: string): Move | null {
  // Read only when first asked for, so opening the app doesn't wait on 549 exercises.
  const { MOVES } = require('./moves') as typeof import('./moves');
  return MOVES[exerciseId] ?? null;
}
