import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Language } from '@/constants/services';

type Theme = 'dark' | 'light';
const LanguageContext = createContext<{ language: Language; setLanguage: (language: Language) => void }>({ language: 'en', setLanguage: () => undefined });
const ThemeContext = createContext<{ theme: Theme; setTheme: (theme: Theme) => void }>({ theme: 'dark', setTheme: () => undefined });
export function LanguageProvider({ children }: { children: ReactNode }) { const [language, setLanguage] = useState<Language>(() => (localStorage.getItem('ui-language') as Language) || 'en'); useEffect(() => localStorage.setItem('ui-language', language), [language]); return <LanguageContext.Provider value={{ language, setLanguage }}>{children}</LanguageContext.Provider>; }
export function ThemeProvider({ children }: { children: ReactNode }) { const [theme, setTheme] = useState<Theme>(() => (localStorage.getItem('ui-theme') as Theme) || 'dark'); useEffect(() => { localStorage.setItem('ui-theme', theme); document.documentElement.dataset.theme = theme; }, [theme]); return <ThemeContext.Provider value={{ theme, setTheme }}>{children}</ThemeContext.Provider>; }
export const useLanguage = () => useContext(LanguageContext);
export const useTheme = () => useContext(ThemeContext);
