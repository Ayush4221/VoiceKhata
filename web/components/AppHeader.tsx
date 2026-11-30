import { useLayoutEffect, useRef } from 'react';
import { animate } from 'motion/mini';
import { pages, type Page } from '@/navigation';
import { useLanguage } from './LanguageProvider';
import { Icon } from './Icon';
import { RegisterSelect } from './RegisterSelect';

function Navigation({page}: {page: Page}) {
  const {t} = useLanguage();
  const nav = useRef<HTMLElement>(null);
  const lastActive = useRef(page);

  useLayoutEffect(() => {
    const previous = lastActive.current;
    lastActive.current = page;
    if (previous === page || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const oldLink = nav.current?.querySelector('[data-tab="' + previous + '"]');
    const indicator = nav.current?.querySelector<HTMLElement>('.nav-indicator');
    if (!oldLink || !indicator) return;
    const from = oldLink.getBoundingClientRect();
    const to = indicator.getBoundingClientRect();
    const offset = 'translate(' + (from.left - to.left) + 'px, ' + (from.top - to.top) + 'px)';
    const animation = animate(indicator, {transform: [offset, 'none']}, {duration: .2, ease: [.16, 1, .3, 1]});
    return () => animation.cancel();
  }, [page]);

  return (
    <nav ref={nav} className="app-nav" id="app-nav" aria-label={t('App navigation')}>
      {(Object.keys(pages) as Page[]).map(item => (
        <a key={item} href={'#' + item} data-tab={item} aria-current={item === page ? 'page' : undefined}>
          {item === page && <span className="nav-indicator" aria-hidden="true" />}
          <Icon name={item} />
          <span className="nav-label">{t(pages[item])}</span>
        </a>
      ))}
    </nav>
  );
}

export function AppHeader({page, shopTitle}: {page: Page; shopTitle?: string}) {
  const {language, setLanguage, t} = useLanguage();
  return (
    <header className="app-top">
      <div className="wrap mast">
        <a href="/" className="brand"><span className="mark"><Icon name="accounts" /></span>Voice Khata</a>
        {shopTitle && <Navigation page={page} />}
        <div className="header-tools">
          {shopTitle && <span className="header-shop" title={shopTitle}>{shopTitle}</span>}
          <div className="language">
            <span id="language-label" className="sr-only">{t('Language')}</span>
            <RegisterSelect id="language" labelId="language-label" globe value={language}
              onValueChange={value => {
                if (value === 'en' || value === 'hi' || value === 'mr') setLanguage(value);
              }}
              options={[{value: 'en', label: 'English', lang: 'en'},
                {value: 'hi', label: 'हिन्दी', lang: 'hi'}, {value: 'mr', label: 'मराठी', lang: 'mr'}]} />
          </div>
        </div>
      </div>
    </header>
  );
}
