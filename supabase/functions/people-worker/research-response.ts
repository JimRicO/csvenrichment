import { z } from 'npm:zod@3';

export const MAX_RESEARCH_OUTPUT_TOKENS = 12000;
const text = z.string().nullable().optional().default(null);
const strings = z.array(z.string()).optional().default([]);
const notableContent = z.array(z.union([z.string(), z.object({ title: z.string().optional(), url: z.string().optional() }).passthrough()])).optional().default([]);
const quotes = z.array(z.union([z.string(), z.object({ quote: z.string(), source_url: text }).passthrough()])).optional().default([]);
export const IntelligenceProfileSchema = z.object({
  identity: z.object({ full_name: text, aliases: strings, photo_url: text }).optional().default({}),
  current_role: z.object({ title: text, company: text, department: text, start_date: text, reports_to: text }).optional().default({}),
  biography: text,
  career_history: z.array(z.object({ company: z.string(), title: z.string(), dates: z.string(), highlights: strings })).optional().default([]),
  education: z.array(z.object({ institution: z.string(), degree: z.string(), field: z.string(), year: text })).optional().default([]),
  public_presence: z.object({ linkedin_url: text, twitter_handle: text, other_profiles: z.record(z.string()).optional().default({}), website: text, notable_content: notableContent }).optional().default({}),
  recent_news: z.array(z.object({ headline: z.string(), source: z.string(), date: z.string(), url: z.string() })).optional().default([]),
  contact: z.object({ email: text, email_confidence: text, email_pattern: text, phone: text, location: text }).optional().default({}),
  insights: z.object({ communication_style: text, key_interests: strings, conversation_starters: strings, quotes }).optional().default({}),
  sources: strings,
  research_summary: text,
});
export type IntelligenceProfile = z.infer<typeof IntelligenceProfileSchema>;

// Only retain fully emitted JSON values. Never complete an unfinished string or fact.
function recoverCompleteFields(raw: string): unknown {
  const stack: string[] = [];
  const candidates: Array<{ end: number; suffix: string }> = [];
  let inString = false;
  let escaped = false;
  for (let i = 0; i < raw.length; i++) {
    const char = raw[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === '{') stack.push('}');
    else if (char === '[') stack.push(']');
    else if (char === '}' || char === ']') {
      if (stack.pop() !== char) throw new Error('Malformed research JSON: mismatched brackets');
      candidates.push({ end: i + 1, suffix: [...stack].reverse().join('') });
    } else if (char === ',') {
      candidates.push({ end: i, suffix: [...stack].reverse().join('') });
    }
  }
  // Recovery is only appropriate for an unfinished container/string, not arbitrary invalid JSON.
  if (stack.length === 0) throw new Error('Malformed research JSON');
  for (const candidate of candidates.reverse()) {
    try { return JSON.parse(raw.slice(0, candidate.end) + candidate.suffix); }
    catch { /* An incomplete key/value or invalid prefix is not recoverable here. */ }
  }
  throw new Error('Research response was truncated before any complete fields; please retry');
}

export function parseResearchResponse(outputText: string): { profile: IntelligenceProfile; recovered: boolean } {
  const cleaned = outputText.replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/```(?:json)?/gi, '').trim();
  const start = cleaned.indexOf('{');
  if (start < 0) throw new Error('Research response contains no JSON dossier; please retry');
  const raw = cleaned.slice(start);
  let value: unknown;
  let recovered = false;
  try { value = JSON.parse(raw); }
  catch {
    // Accept a complete object followed by commentary without marking it truncated.
    const end = raw.lastIndexOf('}');
    try { value = JSON.parse(raw.slice(0, end + 1)); }
    catch { value = recoverCompleteFields(raw); recovered = true; }
  }
  let parsed = IntelligenceProfileSchema.safeParse(value);
  let discardedInvalidFields = false;
  // A malformed optional section must not erase a usable biography or role.
  // Remove only the rejected value (or rejected array entry), then validate again.
  for (let attempt = 0; !parsed.success && attempt < 100; attempt++) {
    const issue = parsed.error.issues[0];
    if (!issue || issue.path.length === 0) break;
    console.warn('Discarding invalid dossier field:', issue.path.join('.'), issue.code);
    const arrayIndex = issue.path.findIndex(part => typeof part === 'number');
    const path = arrayIndex >= 0 ? issue.path.slice(0, arrayIndex + 1) : issue.path;
    let parent: unknown = value;
    for (const part of path.slice(0, -1)) {
      if (typeof parent !== 'object' || parent === null) break;
      parent = (parent as Record<string | number, unknown>)[part];
    }
    const key = path[path.length - 1];
    if (Array.isArray(parent) && typeof key === 'number') parent.splice(key, 1);
    else if (typeof parent === 'object' && parent !== null && key !== undefined) delete (parent as Record<string | number, unknown>)[key];
    else break;
    discardedInvalidFields = true;
    parsed = IntelligenceProfileSchema.safeParse(value);
  }
  if (!parsed.success) throw new Error('Research response has invalid dossier fields; please retry');
  const profile = parsed.data;
  if (!(profile.biography?.trim() || profile.current_role.title?.trim() || profile.current_role.company?.trim() || profile.career_history.length || profile.education.length || profile.recent_news.length || profile.public_presence.linkedin_url || profile.contact.email)) {
    throw new Error('Research response contains no usable dossier details; please retry');
  }
  if (recovered || discardedInvalidFields) {
    const reason = recovered ? 'the response was truncated' : 'some returned fields had unsupported formats';
    profile.research_summary = [profile.research_summary, `Partial dossier: ${reason}. Only complete, validated fields were retained; missing sections require a new research run.`].filter(Boolean).join('\n');
  }
  return { profile, recovered: recovered || discardedInvalidFields };
}
