import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { Request, Response } from 'express';
import { inBoth, later, say, useRequestLanguage } from './language.js';

const requestIn = (language: string | false) => ({ acceptsLanguages: () => language }) as unknown as Request;
const answerTo = (language: string | false, text: () => string) => {
  let answer = '';
  useRequestLanguage(requestIn(language), {} as Response, () => (answer = text()));
  return answer;
};

describe('the language of the API', () => {
  const hello = later('مرحبا', 'Bonjour');

  it('follows the request, Arabic by default', () => {
    expect(answerTo('fr', hello)).toBe('Bonjour');
    expect(answerTo('ar', hello)).toBe('مرحبا');
    expect(answerTo(false, hello)).toBe('مرحبا');
    expect(hello()).toBe('مرحبا');
  });

  it('keeps two requests answered at once apart', async () => {
    const slow = (language: string) =>
      new Promise<string>((done) =>
        useRequestLanguage(requestIn(language), {} as Response, async () => {
          await new Promise((r) => setTimeout(r, 5));
          done(hello());
        }),
      );
    expect(await Promise.all([slow('fr'), slow('ar'), slow('fr')])).toEqual(['Bonjour', 'مرحبا', 'Bonjour']);
  });

  it('writes stored texts in both, whoever asks', () => {
    const text = () => `${hello()} ${say('أمين', 'Amine')}`;
    expect(inBoth(text)).toEqual({ ar: 'مرحبا أمين', fr: 'Bonjour Amine' });
    useRequestLanguage(requestIn('fr'), {} as Response, () => expect(inBoth(text).ar).toBe('مرحبا أمين'));
  });
});

/** Every exception and validation message of the API, read from the source. */
describe('the texts in the source', () => {
  const SRC = join(import.meta.dirname, '../..');
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) return files(path);
      return name.endsWith('.ts') && !name.endsWith('.spec.ts') ? [path] : [];
    });
  const LITERAL = "'[^'\\n]*'|`[^`]*`";
  const PAIR = new RegExp(`\\b(?:say|later)\\(\\s*(${LITERAL}),\\s*(${LITERAL}),?\\s*\\)`, 'g');
  const sources = files(SRC).map((path) => ({ path, code: readFileSync(path, 'utf8') }));
  const pairs = sources.flatMap(({ code }) => [...code.matchAll(PAIR)].map(([, ar, fr]) => [ar, fr]));

  it('no exception or validation message is in one language only', () => {
    const alone = sources.flatMap(({ path, code }) =>
      [...code.matchAll(/(?:Exception\(|[mM]essage: )\s*['`][^'`]*[\u0600-\u06ff][^'`]*['`]/g)].map(([text]) => `${path}: ${text}`),
    );
    expect(alone).toEqual([]);
  });

  it('French texts hold the same values, no Arabic, and French punctuation', () => {
    expect(pairs.length).toBeGreaterThan(150);
    const values = (text: string) => (text.match(/\$\{[^}]+\}/g) ?? []).sort();
    for (const [ar, fr] of pairs) {
      const words = fr.replace(/\$\{[^}]+\}/g, '');
      expect(words, fr).not.toMatch(/[\u0600-\u06ff]/);
      expect(words, fr).not.toMatch(/ [:;?!»]|« |\p{L}'\p{L}/u);
      // Lists are joined, and a missing branch named, differently in each language.
      if (!/join\(|\?\?/.test(ar)) expect(values(fr), fr).toEqual(values(ar));
    }
  });
});
