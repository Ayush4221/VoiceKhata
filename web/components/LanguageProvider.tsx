import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { readLanguage, translate, type Language } from '@/copy';

const LanguageContext = createContext({
  language: 'en' as Language,
  setLanguage: (_language: Language) => {},
  t: (key: string) => key
});

export function LanguageProvider({children}: {children: ReactNode}) {
  const [language, setLanguage] = useState(readLanguage);
  useEffect(() => {
    document.documentElement.lang = language;
    try { localStorage.setItem('voice-khata-language', language); } catch {}
  }, [language]);

  return <LanguageContext.Provider value={{language, setLanguage, t: key => translate(key, language)}}>
    {children}
  </LanguageContext.Provider>;
}

export const useLanguage = () => useContext(LanguageContext);
