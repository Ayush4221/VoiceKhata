import { useEffect, useState } from 'react';
import { api, errorMessage, type Shop } from '@/lib/api';
import { writePending } from '@/lib/pending';

type Access =
  | {kind: 'loading'}
  | {kind: 'error'; message: string}
  | {kind: 'guest'; recovery: boolean; resetToken: string | null; message: string}
  | {kind: 'shop'; shop: Shop; message?: string};

export function useSession() {
  const [access, setAccess] = useState<Access>({kind: 'loading'});

  useEffect(() => {
    let active = true;
    const link = new URLSearchParams(window.location.hash.slice(1));
    async function open() {
      const session = await api.session();
      if (!active) return;
      let message = '';
      let shopMessage: string | undefined;
      const verify = link.get('verify');
      const resetToken = link.get('reset');
      if (verify) {
        history.replaceState(null, '', location.pathname + location.search);
        try {
          message = (await api.verify(verify)).message;
          if (session.title) shopMessage = 'Email verified.';
        } catch (error) {
          message = errorMessage(error);
          if (session.title) shopMessage = 'Email could not be verified.';
        }
      }
      if (!active) return;
      if (session.title && !resetToken) setAccess({kind: 'shop', shop: {...session, title: session.title}, message: shopMessage});
      else setAccess({kind: 'guest', recovery: Boolean(session.recovery), resetToken, message});
    }
    void open().catch(error => {
      if (active) setAccess({kind: 'error', message: errorMessage(error)});
    });
    return () => { active = false; };
  }, []);

  async function signOut() {
    await api.logout();
    writePending(null);
    window.location.assign('/');
  }

  return {
    access,
    openShop: (shop: Shop) => setAccess({kind: 'shop', shop}),
    signOut
  };
}
