/**
 * The follow-up of a pilgrim (phase 2, piece 5): where they are with each
 * office or platform before the trip. No official text lists what an agency
 * does for each person (docs/PHASE_2_UMRAH.md), so each agency chooses which
 * steps it follows, and nothing here refuses a booking or a departure.
 */

/** In the order they are shown and stored. */
export const FOLLOW_UP_STEPS = [
  /** Declared on the Umrah portal of the national office (ONPO). */
  'onpo',
  'insurance',
  /** Entered on Nusuk Masar, where the hotels must be recorded before a visa. */
  'nusuk',
  'visa',
] as const;

/** The same for every step. */
export const STEP_STATES = ['todo', 'sent', 'done', 'refused'] as const;

/** `date`: the day it reached this state, "YYYY-MM-DD". */
export type StepValues = { state: string; number: string | null; date: string | null };
/** What a step without a row says. */
export const NOT_STARTED: StepValues = { state: 'todo', number: null, date: null };

/** Left out: stays as it is. */
export type StepChange = { state?: string; number?: string | null; date?: string | null };

/**
 * A step after a change. Reaching another state dates it today unless a day is
 * given; the state it already has keeps its day, so marking a whole group as
 * done does not re-date those who were. A step to do has no date.
 */
export function changeStep(current: StepValues, { state = current.state, number, date }: StepChange, today: string): StepValues {
  return {
    state,
    number: number === undefined ? current.number : number,
    date: state === 'todo' ? null : (date ?? (state === current.state ? current.date : today)),
  };
}

export const sameStep = (a: StepValues, b: StepValues) => a.state === b.state && a.number === b.number && a.date === b.date;
