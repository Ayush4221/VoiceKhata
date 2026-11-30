import { useState, type FormEvent } from 'react';
import { api, errorMessage, type Shop } from '@/lib/api';
import { formText } from '@/lib/ledger';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Icon } from './Icon';
import { useLanguage } from './LanguageProvider';

const story = [
  ['voice', 'Say the name and amount'],
  ['review', 'Check the entry before saving'],
  ['accounts', 'See what’s still due']
] as const;

export function AuthScreen({recovery, resetToken, message, onSignIn}: {
  recovery: boolean;
  resetToken: string | null;
  message: string;
  onSignIn: (shop: Shop) => void;
}) {
  const {t} = useLanguage();
  const [registering, setRegistering] = useState(false);
  const [reset, setReset] = useState(resetToken);
  const [status, setStatus] = useState(message);
  const [busy, setBusy] = useState(false);

  async function authenticate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const credentials = {email: formText(form, 'email'), password: formText(form, 'password')};
    setBusy(true);
    setStatus('');
    try {
      const shop = registering ? await api.register({...credentials, title: formText(form, 'title')}) :
        await api.signIn(credentials);
      onSignIn(shop);
    } catch (error) {
      setStatus(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!reset || busy) return;
    const password = formText(new FormData(event.currentTarget), 'password');
    setBusy(true);
    try {
      setStatus((await api.reset(reset, password)).message);
      history.replaceState(null, '', location.pathname + location.search);
      setReset(null);
    } catch (error) {
      setStatus(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id="access" className="access motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-3 duration-300" aria-labelledby="access-title">
      <div className="access-story">
        <span className="story-mark"><Icon name="voice" /></span>
        <div>
          <h2>{t('Your khata, by voice.')}</h2>
          <p>{t('Record shop credit and payments as they happen.')}</p>
        </div>
        <ol className="story-steps">
          {story.map(([icon, text]) => <li key={text}><Icon name={icon} /><span>{t(text)}</span></li>)}
        </ol>
      </div>
      <div className="access-form-panel">
        <h1 id="access-title">{t(reset ? 'Set password' : registering ? 'Create your shop' : 'Sign in to Voice Khata')}</h1>
        {reset ? (
          <form id="reset-form" onSubmit={changePassword}>
            <label><span>{t('New password')}</span><Input name="password" type="password" minLength={12} maxLength={200} autoComplete="new-password" required /></label>
            <Button disabled={busy}>{t('Set password')}</Button>
          </form>
        ) : (
          <form id="auth-form" onSubmit={authenticate}>
            {registering && <label id="shop-field"><span>{t('Shop name')}</span><Input id="shop-name" name="title" maxLength={80} autoComplete="organization" required /></label>}
            <label><span>{t('Email')}</span><Input name="email" type="email" autoComplete="username" required maxLength={254} /></label>
            <label><span>{t('Password')}</span><Input id="password" name="password" type="password"
              autoComplete={registering ? 'new-password' : 'current-password'} required minLength={registering ? 12 : undefined} maxLength={200} /></label>
            <div className="actions">
              <Button id="auth-submit" size="lg" disabled={busy}>{t(registering ? 'Create shop' : 'Sign in')}</Button>
              <Button type="button" id="auth-switch" variant="outline" size="lg" disabled={busy}
                onClick={() => { setRegistering(value => !value); setStatus(''); }}>
                {t(registering ? 'Back to sign in' : 'Create a shop')}
              </Button>
            </div>
            {recovery && !registering && <Button type="button" id="reset-link" variant="link" disabled={busy}
              onClick={async event => {
                const form = event.currentTarget.form;
                if (!form || busy) return;
                setBusy(true);
                try { setStatus((await api.requestReset(formText(new FormData(form), 'email'))).message); }
                catch (error) { setStatus(errorMessage(error)); }
                finally { setBusy(false); }
              }}>{t('Send password reset link')}</Button>}
          </form>
        )}
        <p id="access-status" role="status">{t(status)}</p>
      </div>
    </section>
  );
}
