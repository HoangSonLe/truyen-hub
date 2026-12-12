import { SITE_CONFIG } from '../config/site';

export function Footer() {
  return (
    <footer className="border-t border-stone-200 py-6 text-center text-xs text-stone-500 dark:border-slate-800 dark:text-slate-500">
      © {new Date().getFullYear()} {SITE_CONFIG.author} · {SITE_CONFIG.name}
    </footer>
  );
}
