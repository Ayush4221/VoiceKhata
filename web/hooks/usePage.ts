import { useEffect, useState } from 'react';
import { currentPage, type Page } from '@/navigation';

export function usePage() {
  const [page, setPage] = useState(currentPage);

  useEffect(() => {
    const onHashChange = () => {
      setPage(currentPage());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  function navigate(nextPage: Page) {
    if (currentPage() === nextPage && location.hash) return;
    const url = new URL(location.href);
    url.hash = nextPage;
    history.pushState(null, '', url);
    setPage(nextPage);
    window.scrollTo(0, 0);
  }

  return {page, navigate};
}
