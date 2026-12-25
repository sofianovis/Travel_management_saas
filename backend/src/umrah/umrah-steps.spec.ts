import { NOT_STARTED, changeStep, sameStep } from './umrah-steps.js';

const TODAY = '2026-12-24';
const sent = { state: 'sent', number: 'A-1', date: '2026-12-10' };

describe('a step of the follow-up', () => {
  it('is dated the day it reaches a state', () => {
    expect(changeStep(NOT_STARTED, { state: 'sent' }, TODAY)).toEqual({ state: 'sent', number: null, date: TODAY });
    expect(changeStep(sent, { state: 'done' }, TODAY)).toEqual({ state: 'done', number: 'A-1', date: TODAY });
    expect(changeStep(sent, { state: 'done', date: '2026-12-20', number: 'V-9' }, TODAY)).toEqual({ state: 'done', number: 'V-9', date: '2026-12-20' });
  });

  it('keeps its day when nothing moves', () => {
    expect(sameStep(changeStep(sent, { state: 'sent' }, TODAY), sent)).toBe(true);
    expect(sameStep(changeStep(sent, {}, TODAY), sent)).toBe(true);
    expect(changeStep(sent, { number: null }, TODAY)).toEqual({ ...sent, number: null });
    expect(changeStep(sent, { date: '2026-12-11' }, TODAY)).toEqual({ ...sent, date: '2026-12-11' });
  });

  it('has no date once it is to do again, and can already have a number', () => {
    expect(changeStep(sent, { state: 'todo' }, TODAY)).toEqual({ state: 'todo', number: 'A-1', date: null });
    expect(changeStep(NOT_STARTED, { number: 'V-1' }, TODAY)).toEqual({ state: 'todo', number: 'V-1', date: null });
  });

  it('leaves unknown the day of a visa recorded before the steps existed', () => {
    const old = { state: 'done', number: 'V-1', date: null };
    expect(changeStep(old, { state: 'done' }, TODAY)).toEqual(old);
  });
});
