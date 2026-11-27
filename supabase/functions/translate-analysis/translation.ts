export const MAX_TRANSLATION_STRINGS = 600;
export const MAX_TRANSLATION_CHARS = 60000;

const PRESERVED_KEYS = new Set([
  'id', 'url', 'urls', 'source', 'source_url', 'sources', 'citations', 'all_citations', 'perplexity_citations',
  'email', 'email_pattern', 'phone', 'website', 'website_url', 'linkedin_url', 'twitter_handle', 'instagram_handle',
  'instagram_url', 'facebook_url', 'photo_url', 'logo_storage_url', 'instagram_profile_pic_url', 'media_urls',
  'visual_dna_media_urls', 'color_palette', 'common_emojis', 'created_at', 'analyzed_at', 'visual_dna_analyzed_at',
  'date', 'start_date', 'first_post', 'last_post', 'last_post_date', 'person_name', 'club_name', 'name', 'company',
  'institution', 'aliases', 'confidence_score', 'email_confidence', 'invisibility_category', 'trend', 'job_id',
]);

const isPreservedText = (value: string) => {
  const text = value.trim();
  return !text || /^(https?:\/\/|www\.|mailto:|tel:)/i.test(text) || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)
    || /^#[0-9a-f]{3,8}$/i.test(text) || /^@[\w.]+$/.test(text) || /^[\d\s.,:%/+\-()]+$/.test(text)
    || /^\d{4}-\d{2}-\d{2}(T[\d:.+-]+Z?)?$/.test(text);
};

export function collectTranslatableStrings(value: unknown, key = ''): string[] {
  if (PRESERVED_KEYS.has(key) || key.endsWith('_url') || key.endsWith('_source')) return [];
  if (typeof value === 'string') return isPreservedText(value) ? [] : [value];
  if (Array.isArray(value)) return value.flatMap((item) => collectTranslatableStrings(item, key));
  if (value && typeof value === 'object') return Object.entries(value).flatMap(([k, v]) => collectTranslatableStrings(v, k));
  return [];
}

export function applyTranslations<T>(value: T, translations: string[]): T {
  let index = 0;
  const walk = (current: unknown, key = ''): unknown => {
    if (PRESERVED_KEYS.has(key) || key.endsWith('_url') || key.endsWith('_source')) return current;
    if (typeof current === 'string') return isPreservedText(current) ? current : translations[index++];
    if (Array.isArray(current)) return current.map((item) => walk(item, key));
    if (current && typeof current === 'object') return Object.fromEntries(Object.entries(current).map(([k, v]) => [k, walk(v, k)]));
    return current;
  };
  const result = walk(value) as T;
  if (index !== translations.length) throw new Error('Translation count mismatch');
  return result;
}

export function parseTranslationArray(raw: string, expected: number): string[] {
  const cleaned = raw.replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/```(?:json)?/gi, '').trim();
  const start = cleaned.indexOf('[');
  const end = cleaned.lastIndexOf(']');
  if (start < 0 || end < start) throw new Error('Translation response was not a JSON array');
  const parsed = JSON.parse(cleaned.slice(start, end + 1));
  if (!Array.isArray(parsed) || parsed.length !== expected || parsed.some((item) => typeof item !== 'string' || !item.trim())) {
    throw new Error('Translation response did not preserve every text value');
  }
  return parsed;
}
