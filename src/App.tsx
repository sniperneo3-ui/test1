import { useEffect, useState } from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';
import { AuditView } from './components/AuditView';
import { PromptView } from './components/PromptView';
import { VerificationView } from './components/VerificationView';
import { SimulatorView } from './components/SimulatorView';

type MainTab = 'audit' | 'prompt' | 'tests' | 'simulator';
type ThemeMode = 'light' | 'dark' | 'system';

export default function App() {
  const [tab, setTab] = useState<MainTab>('audit');
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      const saved = window.localStorage.getItem('td_audit_theme');
      if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
    } catch {
      // ignore storage access issues
    }
    return 'light';
  });

  useEffect(() => {
    const root = document.documentElement;
    const apply = () => {
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      const useDark = theme === 'dark' || (theme === 'system' && prefersDark);
      root.classList.toggle('dark', useDark);
    };
    apply();
    try {
      window.localStorage.setItem('td_audit_theme', theme);
    } catch {
      // ignore storage access issues
    }
    if (theme === 'system') {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      mq.addEventListener('change', apply);
      return () => mq.removeEventListener('change', apply);
    }
  }, [theme]);

  const cycleTheme = () => {
    setTheme((prev) => (prev === 'light' ? 'dark' : prev === 'dark' ? 'system' : 'light'));
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Title */}
          <button
            type="button"
            onClick={() => setTab('audit')}
            className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap shrink-0"
          >
            Trivia Duel Audit
          </button>

          {/* Zone 2: 4 concise single-line nav links */}
          <nav
            aria-label="Primary workspace navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium"
          >
            {(
              [
                ['audit', 'Gap Audit'],
                ['prompt', 'Hardened Prompt'],
                ['tests', 'Verification'],
                ['simulator', 'Flow Simulator']
              ] as [MainTab, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                  tab === id
                    ? 'text-blue-700 dark:text-blue-400 border-blue-700 dark:border-blue-400'
                    : 'text-slate-600 dark:text-slate-400 border-transparent hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          {/* Zone 3: 1 primary action (Theme cycle) */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={cycleTheme}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
            >
              {theme === 'light' && <Sun className="w-3.5 h-3.5" />}
              {theme === 'dark' && <Moon className="w-3.5 h-3.5" />}
              {theme === 'system' && <Monitor className="w-3.5 h-3.5" />}
              <span>{theme === 'light' ? 'Light' : theme === 'dark' ? 'Dark' : 'System'}</span>
            </button>
          </div>
        </div>

        {/* Mobile navigation strip */}
        <div className="md:hidden border-t border-slate-100 dark:border-slate-800 px-3 py-2 flex items-center gap-1 overflow-x-auto">
          {(
            [
              ['audit', 'Gap Audit'],
              ['prompt', 'Prompt'],
              ['tests', 'Tests'],
              ['simulator', 'Simulator']
            ] as [MainTab, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                tab === id
                  ? 'bg-blue-700 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        {tab === 'audit' && <AuditView />}
        {tab === 'prompt' && <PromptView />}
        {tab === 'tests' && <VerificationView />}
        {tab === 'simulator' && <SimulatorView />}
      </main>
    </div>
  );
}
