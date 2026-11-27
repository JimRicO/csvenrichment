import { assertEquals, assertThrows } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { applyTranslations, collectTranslatableStrings, parseTranslationArray } from './translation.ts';

Deno.test('translation keeps links, contacts, names, colors and numbers unchanged', () => {
  const source = { person_name: 'Ana Ruiz', biography: 'Club founder', email: 'ana@example.com', biography_source: 'https://example.com', color_palette: ['#FF6600'], score: 74, tone: 'friendly' };
  assertEquals(collectTranslatableStrings(source), ['Club founder', 'friendly']);
  assertEquals(applyTranslations(source, ['Fundadora del club', 'amigable']), { ...source, biography: 'Fundadora del club', tone: 'amigable' });
});
Deno.test('translation rejects missing values instead of showing partial results', () => {
  assertThrows(() => parseTranslationArray('["Uno"]', 2));
  assertThrows(() => applyTranslations({ a: 'One', b: 'Two' }, ['Uno']));
});
Deno.test('translation accepts a fenced JSON array', () => {
  assertEquals(parseTranslationArray('```json\n["Bonjour"]\n```', 1), ['Bonjour']);
});
