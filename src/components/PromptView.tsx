import { useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import { HARDENED_PROMPT_SECTIONS, buildFullHardenedPrompt } from '../data/hardenedPrompt';

export function PromptView() {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const fullPrompt = buildFullHardenedPrompt();

  const copyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
  };

  const downloadMarkdown = () => {
    const blob = new Blob([`# Trivia Duel — Hardened Implementation Prompt\n\n${fullPrompt}\n`], {
      type: 'text/markdown;charset=utf-8'
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'trivia-duel-hardened-prompt.md';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-slate-200 dark:border-slate-800 pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
            02. Hardened Implementation Prompt
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Ready-to-Paste Specification for VS Code &amp; Gemini CLI
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
            Incorporates every fix from the audit: static Capacitor export boundary, Altare free-tier
            runtime hygiene, pure Persian/English isolation, OTP lockouts, avatar ownership checks,
            and server-authoritative anti-cheat rules.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={downloadMarkdown}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Download .md
          </button>
          <button
            type="button"
            onClick={() => copyText('full', fullPrompt)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-blue-700 hover:bg-blue-800 text-white transition-colors whitespace-nowrap shrink-0"
          >
            {copiedId === 'full' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedId === 'full' ? 'Copied Full Prompt' : 'Copy Full Prompt'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[240px_1fr] gap-6 items-start">
        <nav
          aria-label="Prompt sections"
          className="lg:sticky lg:top-20 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 p-3 space-y-1"
        >
          {HARDENED_PROMPT_SECTIONS.map((s) => (
            <a
              key={s.id}
              href={`#prompt-${s.id}`}
              className="block px-3 py-2 text-xs font-medium rounded-md text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
            >
              {s.title}
            </a>
          ))}
        </nav>

        <div className="space-y-4">
          {HARDENED_PROMPT_SECTIONS.map((s) => (
            <section
              key={s.id}
              id={`prompt-${s.id}`}
              className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 overflow-hidden"
            >
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{s.title}</h2>
                <button
                  type="button"
                  onClick={() => copyText(s.id, `## ${s.title}\n\n${s.content}`)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                >
                  {copiedId === s.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedId === s.id ? 'Copied' : 'Copy Section'}
                </button>
              </div>
              <pre className="p-5 text-xs leading-6 text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-words font-mono bg-slate-50/60 dark:bg-slate-950/60">
                {s.content}
              </pre>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
