import { createContext, useCallback, useContext, useEffect, useState } from 'react';

const KEY = 'eva-theme'; // shared with the public QR page (public/index.ejs)
const ThemeCtx = createContext({ theme: 'dark', toggle() {} });
export const useTheme = () => useContext(ThemeCtx);

const initial = () => (document.documentElement.classList.contains('dark') ? 'dark' : 'light');

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(initial);

  // Class flips synchronously with the state so chart code reading CSS vars on re-render sees the new palette.
  const toggle = useCallback(() => {
    setTheme((t) => {
      const next = t === 'dark' ? 'light' : 'dark';
      document.documentElement.classList.toggle('dark', next === 'dark');
      try {
        localStorage.setItem(KEY, next);
      } catch {}
      return next;
    });
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  return <ThemeCtx.Provider value={{ theme, toggle }}>{children}</ThemeCtx.Provider>;
}
