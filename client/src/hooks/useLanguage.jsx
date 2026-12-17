import React, { createContext, useContext, useEffect, useState } from 'react';

const LanguageContext = createContext({
  lang: 'id',
  setLang: () => {},
  toggleLang: () => {},
});

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(() => {
    try {
      const saved = localStorage.getItem('gw_lang');
      return saved === 'en' ? 'en' : 'id';
    } catch {
      return 'id';
    }
  });

  const setLang = (next) => {
    const normalized = next === 'en' ? 'en' : 'id';
    setLangState(normalized);
    try {
      localStorage.setItem('gw_lang', normalized);
    } catch {
      // ignore storage quota errors
    }
  };

  const toggleLang = () => setLang(lang === 'id' ? 'en' : 'id');

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  return (
    <LanguageContext.Provider value={{ lang, setLang, toggleLang }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}
