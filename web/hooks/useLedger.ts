import { useCallback, useEffect, useRef, useState } from 'react';
import { api, errorMessage, type DashboardData, type Person, type Statement } from '@/lib/api';

type AccountState =
  | {kind: 'empty'}
  | {kind: 'loading'}
  | {kind: 'loaded'; statement: Statement}
  | {kind: 'error'; message: string};

function keepAccountInUrl(id: string | null) {
  const url = new URL(location.href);
  if (id) url.searchParams.set('person', id);
  else url.searchParams.delete('person');
  if (url.href !== location.href) history.replaceState(null, '', url);
}

export function useLedger(initialPeople: Person[]) {
  const [people, setPeople] = useState(initialPeople);
  const [selected, setSelected] = useState<string | null>(null);
  const [account, setAccount] = useState<AccountState>({kind: 'empty'});
  const [stats, setStats] = useState<DashboardData | null>(null);
  const [statsError, setStatsError] = useState('');
  const [loadingStats, setLoadingStats] = useState(true);
  const [notice, setNotice] = useState<{text: string; success: boolean} | null>(null);
  const accountRequest = useRef(0);
  const dashboardRequest = useRef(0);

  const reloadDashboard = useCallback(async () => {
    const requestId = ++dashboardRequest.current;
    setLoadingStats(true);
    setStatsError('');
    try {
      const data = await api.dashboard();
      if (dashboardRequest.current === requestId) setStats(data);
    } catch (error) {
      if (dashboardRequest.current === requestId) setStatsError(errorMessage(error));
    } finally {
      if (dashboardRequest.current === requestId) setLoadingStats(false);
    }
  }, []);

  const select = useCallback(async (id: string) => {
    const requestId = ++accountRequest.current;
    setSelected(id);
    keepAccountInUrl(id);
    setAccount({kind: 'loading'});
    setNotice(null);
    try {
      const statement = await api.statement(id);
      if (accountRequest.current === requestId) setAccount({kind: 'loaded', statement});
    } catch (error) {
      if (accountRequest.current === requestId) setAccount({kind: 'error', message: errorMessage(error)});
    }
  }, []);

  useEffect(() => {
    void reloadDashboard();
    const accountId = new URL(location.href).searchParams.get('person');
    if (accountId && initialPeople.some(person => person.id === accountId)) void select(accountId);
    else if (accountId) keepAccountInUrl(null);
    return () => { accountRequest.current++; dashboardRequest.current++; };
  }, [initialPeople, reloadDashboard, select]);

  return {
    people, setPeople, selected, select, account, stats, statsError, loadingStats, reloadDashboard, notice, setNotice
  };
}

export type Ledger = ReturnType<typeof useLedger>;
