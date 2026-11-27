import { useMemo, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';

export const PEOPLE_TRANSLATION_FIELDS = ['biography', 'job_title', 'department', 'reports_to', 'context', 'previous_roles', 'education', 'notable_achievements', 'recent_news', 'notable_content', 'communication_style', 'key_interests', 'conversation_starters', 'quotes', 'research_summary'];
export const CLUB_TRANSLATION_FIELDS = ['description', 'attitude', 'aesthetics', 'perplexity_description', 'founder_info', 'instagram_bio', 'key_people', 'recent_activities', 'visual_dna', 'voice_dna', 'ctlt_matches', 'score_factors'];

export function useAnalysisTranslation<T extends object>(original: T | null, fields?: string[]) {
  const content = useMemo(() => {
    if (!original) return null;
    return fields ? Object.fromEntries(Object.entries(original).filter(([key]) => fields.includes(key))) : original;
  }, [original, fields]);
  const sourceKey = JSON.stringify(content);
  const currentSource = useRef(sourceKey);
  currentSource.current = sourceKey;
  const [language, setLanguage] = useState('');
  const [result, setResult] = useState<{ sourceKey: string; language: string; content: Partial<T> } | null>(null);
  const [showTranslation, setShowTranslation] = useState(true);
  const [isTranslating, setIsTranslating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const active = result?.sourceKey === sourceKey ? result : null;

  const translate = async () => {
    if (!content || !language.trim() || isTranslating) return;
    const requestedLanguage = language.trim();
    setIsTranslating(true);
    setError(null);
    try {
      const { data, error: invokeError } = await supabase.functions.invoke('translate-analysis', { body: { language: requestedLanguage, content } });
      if (invokeError) {
        let message = invokeError.message;
        if (invokeError.context instanceof Response) {
          const body = await invokeError.context.json().catch(() => null);
          if (typeof body?.error === 'string') message = body.error;
        }
        throw new Error(message);
      }
      if (data?.error) throw new Error(data.error);
      if (!data?.translated || typeof data.translated !== 'object' || Array.isArray(data.translated)) throw new Error('Translation returned no result.');
      if (currentSource.current !== sourceKey) return;
      setResult({ sourceKey, language: requestedLanguage, content: data.translated });
      setShowTranslation(true);
    } catch (err) {
      if (currentSource.current === sourceKey) setError(err instanceof Error ? err.message : 'Translation failed.');
    } finally {
      setIsTranslating(false);
    }
  };

  return {
    displayed: original && active && showTranslation ? { ...original, ...active.content } : original,
    language, setLanguage, translate, isTranslating, error,
    translatedLanguage: active?.language ?? null,
    isTranslated: Boolean(active && showTranslation),
    toggleOriginal: () => setShowTranslation((value) => !value),
    hasContent: Boolean(content && Object.values(content).some(Boolean)),
  };
}
