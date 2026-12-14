import { Link } from 'react-router-dom';
import { BookOpen, Moon, Sun } from 'lucide-react';
import { SITE_CONFIG } from '../config/site';
import { useUiTheme } from '../context/ThemeContext';
import { DonateButton } from './DonateButton';
import { VbookButton } from './VbookButton';

export function Navbar() {
  const { uiTheme, toggleUiTheme } = useUiTheme();

  return (
    <header className="sticky top-0 z-40 h-14 border-b border-stone-200 bg-white/90 backdrop-blur-sm dark:border-slate-800 dark:bg-[#0d1117]/90">
      <div className="mx-auto flex h-full max-w-5xl items-center justify-between px-4 sm:px-6">
        <Link to="/" className="flex items-center gap-2 text-lg font-bold">
          <BookOpen className="h-5 w-5 text-amber-600" />
          {SITE_CONFIG.name}
        </Link>
        <div className="flex items-center gap-2">
          <VbookButton />
          <DonateButton />
          <button
            type="button"
            onClick={toggleUiTheme}
            title={uiTheme === 'dark' ? 'Giao diện sáng' : 'Giao diện tối'}
            className="rounded-lg p-2 text-stone-500 hover:bg-stone-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            {uiTheme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </header>
  );
}
