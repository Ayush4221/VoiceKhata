import { AppHeader } from './components/AppHeader';
import { AuthScreen } from './components/AuthScreen';
import { useLanguage } from './components/LanguageProvider';
import { Workspace } from './components/Workspace';
import { usePage } from './hooks/usePage';
import { useSession } from './hooks/useSession';

export function App() {
  const {t} = useLanguage();
  const {page, navigate} = usePage();
  const {access, openShop, signOut} = useSession();

  return (
    <>
      <AppHeader page={page} shopTitle={access.kind === 'shop' ? access.shop.title : undefined} />
      <main className="wrap">
        {access.kind === 'loading' && <p id="boot" role="status">{t('Opening Voice Khata…')}</p>}
        {access.kind === 'error' && <p id="boot" role="status">{t('Could not open Voice Khata. Refresh to retry.')} {access.message}</p>}
        {access.kind === 'guest' && <AuthScreen recovery={access.recovery} resetToken={access.resetToken}
          message={access.message} onSignIn={openShop} />}
        {access.kind === 'shop' && <Workspace shop={access.shop} page={page} navigate={navigate}
          initialStatus={access.message} signOut={signOut} />}
      </main>
    </>
  );
}
