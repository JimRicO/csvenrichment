import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { z } from 'npm:zod@3';
import { applyTranslations, collectTranslatableStrings, MAX_TRANSLATION_CHARS, MAX_TRANSLATION_STRINGS, parseTranslationArray } from './translation.ts';

const BodySchema = z.object({ language: z.string().trim().min(2).max(60), content: z.record(z.unknown()) });
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Use POST.' }, 405);
  try {
    const authorization = req.headers.get('Authorization');
    const url = Deno.env.get('SUPABASE_URL');
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
    if (!url || !anonKey) return json({ error: 'Translation is not configured.' }, 500);
    if (!authorization?.startsWith('Bearer ')) return json({ error: 'Sign in to translate results.' }, 401);
    const client = createClient(url, anonKey);
    const { data: claims, error: authError } = await client.auth.getClaims(authorization.slice(7));
    if (authError || !claims?.claims?.sub || claims.claims.role !== 'authenticated') return json({ error: 'Sign in to translate results.' }, 401);
    const requestBody = await req.text();
    if (requestBody.length > 120000) return json({ error: 'This result is too large to translate at once.' }, 413);
    let decoded;
    try { decoded = JSON.parse(requestBody); } catch { return json({ error: 'Invalid JSON request.' }, 400); }
    const parsed = BodySchema.safeParse(decoded);
    if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
    const { language, content } = parsed.data;
    const strings = collectTranslatableStrings(content);
    if (strings.length === 0) return json({ translated: content });
    if (strings.length > MAX_TRANSLATION_STRINGS || strings.join('').length > MAX_TRANSLATION_CHARS) return json({ error: 'This result is too large to translate at once.' }, 413);
    const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
    if (!apiKey) return json({ error: 'Translation is not configured.' }, 500);

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: 'claude-sonnet-4-5-20250929',
        max_tokens: 16000,
        system: 'You are a professional translator for padel market research. Translate each string faithfully into the requested language. Keep proper names, brands, URLs, emails, numbers, hashtags and emojis unchanged. Do not add, remove, summarize or explain facts. Return only a JSON array of strings with exactly the same length and order.',
        messages: [{ role: 'user', content: `Target language: ${language}\n\n${JSON.stringify(strings)}` }],
      }),
    });
    if (response.status === 429) return json({ error: 'Translation is busy. Try again in a minute.' }, 429);
    if (!response.ok) {
      console.error('Anthropic translation error', response.status, await response.text());
      return json({ error: 'Translation failed.' }, 502);
    }
    const data = await response.json();
    const text = (data.content ?? []).filter((part: { type?: string }) => part.type === 'text').map((part: { text: string }) => part.text).join('');
    return json({ translated: applyTranslations(content, parseTranslationArray(text, strings.length)) });
  } catch (error) {
    console.error('translate-analysis failed', error);
    return json({ error: error instanceof Error ? error.message : 'Translation failed.' }, 500);
  }
});
