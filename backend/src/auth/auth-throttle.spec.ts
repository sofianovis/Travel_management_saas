import { describe, expect, it } from 'vitest';
import { inLanguage } from '../common/i18n/language.js';
import { waitMessage } from './auth-throttle.js';

describe('too many attempts: how long to wait', () => {
  it.each([
    [0, 'بعد دقيقة واحدة.', 'dans une minute.'],
    [60, 'بعد دقيقة واحدة.', 'dans une minute.'],
    [61, 'بعد دقيقتين.', 'dans deux minutes.'],
    [600, 'بعد 10 دقائق.', 'dans 10 minutes.'],
    [601, 'بعد 11 دقيقة.', 'dans 11 minutes.'],
    [900, 'بعد 15 دقيقة.', 'dans 15 minutes.'],
  ])('%i seconds', (seconds, ar, fr) => {
    expect(inLanguage('ar', () => waitMessage(seconds))).toContain(ar);
    expect(inLanguage('fr', () => waitMessage(seconds))).toContain(fr);
  });
});
