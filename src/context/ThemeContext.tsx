import React, { createContext, useContext, useEffect, useState } from 'react';
import { getUiTheme, setUiTheme as persistUiTheme } from '../lib/storage';

interface ThemeContextValue {
  uiTheme: 'light' | 'dark';
  toggleUiTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [uiTheme, setUiTheme] = useState<'light' | 'dark'>(() => getUiTheme());

  useEffect(() => {
    const root = document.documentElement;
    if (uiTheme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    persistUiTheme(uiTheme);
  }, [uiTheme]);

  const toggleUiTheme = () => {
    setUiTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  return (
    <ThemeContext.Provider value={{ uiTheme, toggleUiTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useUiTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useUiTheme phải được dùng bên trong ThemeProvider');
  }
  return ctx;
}
