import { useEffect, useId, useState } from 'react';
import { Languages, Loader2, RotateCcw } from 'lucide-react';
import { LovableMark } from '@lovable.dev/cloud-auth-js/react';
import { lovable } from '@/integrations/lovable/index';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';

interface TranslationControlsProps {
  language: string;
  setLanguage: (value: string) => void;
  translate: () => Promise<void>;
  isTranslating: boolean;
  error: string | null;
  translatedLanguage: string | null;
  isTranslated: boolean;
  toggleOriginal: () => void;
  hasContent: boolean;
}

export default function TranslationControls(props: TranslationControlsProps) {
  const id = useId();
  const [signInOpen, setSignInOpen] = useState(false);
  const [signInError, setSignInError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [email, setEmail] = useState('');
  const [emailSent, setEmailSent] = useState(false);
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) setSignInOpen(false);
    });
    return () => subscription.unsubscribe();
  }, []);

  const requestTranslation = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) { setSignInOpen(true); return; }
    await props.translate();
  };
  const signIn = async (provider: 'google' | 'lovable') => {
    setSigningIn(true);
    setSignInError(null);
    try {
      const result = await lovable.auth.signInWithOAuth(provider, { redirect_uri: window.location.origin });
      if (result.error) throw result.error;
      if (!result.redirected) { setSignInOpen(false); await props.translate(); }
    } catch (error) {
      setSignInError(error instanceof Error ? error.message : 'Sign-in failed.');
    } finally { setSigningIn(false); }
  };

  return (
    <div className="space-y-2" data-analysis-translation>
      <div className="flex flex-wrap items-center gap-2">
        <Languages className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
        <label htmlFor={id} className="text-sm">Translate to</label>
        <Input id={id} aria-label="Translation language" value={props.language} onChange={(event) => props.setLanguage(event.target.value)} placeholder="Language" maxLength={60} list={`${id}-languages`} className="h-9 w-40 max-w-full" disabled={props.isTranslating} onKeyDown={(event) => { if (event.key === 'Enter') void requestTranslation(); }} />
        <datalist id={`${id}-languages`}>
          {['English', 'French', 'Spanish', 'Portuguese', 'German', 'Italian', 'Arabic'].map((language) => <option key={language} value={language} />)}
        </datalist>
        <Button size="sm" onClick={() => void requestTranslation()} disabled={!props.language.trim() || props.isTranslating || !props.hasContent}>
          {props.isTranslating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Languages className="h-4 w-4" />}
          {props.isTranslating ? 'Translating…' : 'Translate'}
        </Button>
        {props.translatedLanguage && (
          <Button variant="outline" size="sm" onClick={props.toggleOriginal} disabled={props.isTranslating}>
            <RotateCcw className="h-4 w-4" />
            {props.isTranslated ? 'Show original' : `Show ${props.translatedLanguage}`}
          </Button>
        )}
      </div>
      {props.translatedLanguage && <p className="text-xs text-muted-foreground" role="status">{props.isTranslated ? `Translation: ${props.translatedLanguage}` : 'Original analysis'}</p>}
      {props.error && <p className="text-sm text-destructive" role="alert">{props.error}</p>}
      <Dialog open={signInOpen} onOpenChange={setSignInOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Sign in to translate</DialogTitle></DialogHeader>
          <Button variant="outline" disabled={signingIn} onClick={() => void signIn('lovable')}><LovableMark />Continue with Lovable</Button>
          <Button variant="outline" className="google-sign-in-button" disabled={signingIn} onClick={() => void signIn('google')}>
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-[18px] w-[18px]"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/><path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/></svg>
            Continue with Google
          </Button>
          <form className="space-y-2" onSubmit={async (event) => {
            event.preventDefault(); setSigningIn(true); setSignInError(null);
            const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: window.location.origin } });
            if (error) setSignInError(error.message); else setEmailSent(true);
            setSigningIn(false);
          }}>
            <Input aria-label="Email address" type="email" autoComplete="email" placeholder="Email address" value={email} onChange={(event) => setEmail(event.target.value)} required disabled={signingIn} />
            <Button className="w-full" variant="outline" disabled={signingIn}>Send sign-in link</Button>
          </form>
          {emailSent && <p role="status" className="text-sm text-muted-foreground">Check your email for the sign-in link.</p>}
          {signInError && <p role="alert" className="text-sm text-destructive">{signInError}</p>}
        </DialogContent>
      </Dialog>
    </div>
  );
}
