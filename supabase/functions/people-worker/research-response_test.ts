import { assertEquals, assertThrows } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { MAX_RESEARCH_OUTPUT_TOKENS, parseResearchResponse } from './research-response.ts';

Deno.test('comprehensive dossiers have a 12000-token allowance', () => {
  assertEquals(MAX_RESEARCH_OUTPUT_TOKENS, 12000);
});
Deno.test('complete JSON, markdown, preambles and thinking blocks preserve fields', () => {
  const dossier = { biography: 'Complete biography', sources: ['https://example.com/source'] };
  for (const raw of [JSON.stringify(dossier), 'Here is the dossier:\n```json\n' + JSON.stringify(dossier) + '\n```', '<think>{internal reasoning}</think>' + JSON.stringify(dossier), JSON.stringify(dossier) + '\nEnd of research.']) {
    const { profile, recovered } = parseResearchResponse(raw);
    assertEquals(profile.biography, dossier.biography);
    assertEquals(profile.sources, dossier.sources);
    assertEquals(recovered, false);
  }
});
Deno.test('truncated nested strings preserve earlier facts without inventing a partial fact', () => {
  const { profile, recovered } = parseResearchResponse('{"biography":"Complete biography","current_role":{"title":"CEO","company":"Unfinished');
  assertEquals(profile.biography, 'Complete biography');
  assertEquals(profile.current_role.title, 'CEO');
  assertEquals(profile.current_role.company, null);
  assertEquals(recovered, true);
  assertEquals(profile.research_summary?.startsWith('Partial dossier:'), true);
});
Deno.test('truncated arrays keep complete entries and discard incomplete entries', () => {
  const { profile } = parseResearchResponse('{"biography":"Complete biography","sources":["https://example.com/1","https://example.com/2","https://exa');
  assertEquals(profile.sources, ['https://example.com/1', 'https://example.com/2']);
});
Deno.test('escaped quotes and braces inside strings do not corrupt recovery', () => {
  const bio = 'A "quoted" biography with {braces} and a backslash \\.';
  const { profile } = parseResearchResponse('{"biography":' + JSON.stringify(bio) + ',"contact":{"email":"cut');
  assertEquals(profile.biography, bio);
  assertEquals(profile.contact.email, null);
});
Deno.test('empty, unusable and malformed responses fail rather than create blank dossiers', () => {
  for (const raw of ['', '{}', '{"identity":{"full_name":"Name"}}', '{"biography":"cut', '{"biography":{"unexpected":"object"}}', '{"biography":"Complete",BROKEN}']) {
    assertThrows(() => parseResearchResponse(raw));
  }
});
Deno.test('structured public appearances and sourced quotes survive validation', () => {
  const content = { title: 'Public interview', url: 'https://example.com/interview' };
  const quote = { quote: 'A complete sourced quote', source_url: 'https://example.com/interview' };
  const { profile } = parseResearchResponse(JSON.stringify({ biography: 'Complete biography', public_presence: { notable_content: ['Plain content', content] }, insights: { quotes: ['Plain quote', quote] } }));
  assertEquals(profile.public_presence.notable_content, ['Plain content', content]);
  assertEquals(profile.insights.quotes, ['Plain quote', quote]);
});
Deno.test('invalid optional fields do not erase complete research or valid sibling entries', () => {
  const { profile, recovered } = parseResearchResponse(JSON.stringify({ biography: 'Complete biography', contact: { email: { unexpected: 'object' }, location: 'Known location' }, insights: { quotes: [null, { unsupported: 'format' }, 'Complete quote'] } }));
  assertEquals(profile.biography, 'Complete biography');
  assertEquals(profile.contact.email, null);
  assertEquals(profile.contact.location, 'Known location');
  assertEquals(profile.insights.quotes, ['Complete quote']);
  assertEquals(recovered, true);
});
