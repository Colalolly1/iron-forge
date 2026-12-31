import type { Move } from '../move';
import { ARMS } from './arms';
import { BENCH } from './bench';
import { FLOOR } from './floor';
import { HINGES } from './hinges';
import { LUNGES_CARDIO } from './lungesCardio';
import { OLYMPIC } from './olympic';
import { PULLS } from './pulls';
import { ROWS } from './rows';
import { SHOULDERS } from './shoulders';
import { SQUATS } from './squats';

/** How each built-in exercise is done, by its id in the exercise library. */
export const MOVES: Record<string, Move> = {
  ...BENCH,
  ...FLOOR,
  ...PULLS,
  ...ROWS,
  ...SHOULDERS,
  ...ARMS,
  ...SQUATS,
  ...LUNGES_CARDIO,
  ...HINGES,
  ...OLYMPIC,
};
