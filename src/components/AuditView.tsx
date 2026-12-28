import { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Search } from 'lucide-react';
import {
  AUDIT_ITEMS,
  type AuditDomain,
  type AuditSeverity
} from '../data/auditItems';

const DOMAINS: ('All' | AuditDomain)[] = [
  'All',
  'Architecture',
  'Altare Hosting',
  'Anti-Cheat',
  'i18n & RTL',
  'Auth & OTP',
  'UX & Alerts'
];

const SEVERITIES: ('All' | AuditSeverity)[] = ['All', 'Critical', 'High', 'Medium'];

function severityTextClass(severity: AuditSeverity): string {
  if (severity === 'Critical') return 'text-red-700 dark:text-red-400 font-semibold';
  if (severity === 'High') return 'text-amber-700 dark:text-amber-400 font-semibold';
  return 'text-blue-700 dark:text-blue-400 font-semibold';
}

export function AuditView() {
  const [domain, setDomain] = useState<'All' | AuditDomain>('All');
  const [severity, setSeverity] = useState<'All' | AuditSeverity>('All');
  const [query, setQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>('AUD-01');

  const counts = useMemo(() => {
    return {
      total: AUDIT_ITEMS.length,
      critical: AUDIT_ITEMS.filter((i) => i.severity === 'Critical').length,
      high: AUDIT_ITEMS.filter((i) => i.severity === 'High').length,
      medium: AUDIT_ITEMS.filter((i) => i.severity === 'Medium').length
    };
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return AUDIT_ITEMS.filter((item) => {
      if (domain !== 'All' && item.domain !== domain) return false;
      if (severity !== 'All' && item.severity !== severity) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.gap.toLowerCase().includes(q) ||
        item.fix.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q)
      );
    });
  }, [domain, severity, query]);

  return (
    <div className="space-y-6">
      {/* Header Summary Strip */}
      <div className="flex flex-col gap-4 border-b border-slate-200 dark:border-slate-800 pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
            01. Gap &amp; Risk Audit
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Specification Contradictions &amp; Hardened Fixes
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
            Every architectural conflict, Altare free-tier constraint, anti-cheat gap, localization leak,
            and account-flow ambiguity identified before VS Code implementation.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-6 text-sm tabular-nums shrink-0">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Findings</div>
            <div className="text-xl font-bold text-slate-900 dark:text-slate-50">{counts.total}</div>
          </div>
          <div>
            <div className="text-xs text-red-700 dark:text-red-400">Critical</div>
            <div className="text-xl font-bold text-red-700 dark:text-red-400">{counts.critical}</div>
          </div>
          <div>
            <div className="text-xs text-amber-700 dark:text-amber-400">High</div>
            <div className="text-xl font-bold text-amber-700 dark:text-amber-400">{counts.high}</div>
          </div>
          <div>
            <div className="text-xs text-blue-700 dark:text-blue-400">Medium</div>
            <div className="text-xl font-bold text-blue-700 dark:text-blue-400">{counts.medium}</div>
          </div>
        </div>
      </div>

      {/* Filters Row */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80">
          {DOMAINS.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDomain(d)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                domain === d
                  ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-50 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {d}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80">
            {SEVERITIES.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSeverity(s)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  severity === s
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-50 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {s}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search findings..."
              aria-label="Search audit findings"
              className="ps-9 pe-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 w-56"
            />
          </div>
        </div>
      </div>

      {/* Findings Table/Accordion */}
      <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 overflow-hidden divide-y divide-slate-200 dark:divide-slate-800">
        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              No findings match the current filters.
            </p>
            <button
              type="button"
              onClick={() => {
                setDomain('All');
                setSeverity('All');
                setQuery('');
              }}
              className="mt-3 px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90 transition-opacity"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          filtered.map((item) => {
            const isOpen = expandedId === item.id;
            return (
              <div key={item.id} className="transition-colors">
                <button
                  type="button"
                  onClick={() => setExpandedId(isOpen ? null : item.id)}
                  className="w-full text-start px-5 py-4 flex items-start justify-between gap-4 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums mb-1">
                      <span className="font-mono font-medium text-slate-700 dark:text-slate-300">
                        {item.id}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{item.domain}</span>
                      <span aria-hidden="true">·</span>
                      <span className={severityTextClass(item.severity)}>{item.severity}</span>
                    </div>
                    <h2 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100">
                      {item.title}
                    </h2>
                  </div>
                  <span className="text-slate-400 shrink-0 mt-1">
                    {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </span>
                </button>

                {isOpen && (
                  <div className="px-5 pb-5 pt-1 bg-slate-50/70 dark:bg-slate-950/50 border-t border-slate-100 dark:border-slate-800/70">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-3 text-sm">
                      <div>
                        <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                          Identified Gap
                        </div>
                        <p className="text-slate-700 dark:text-slate-300 leading-relaxed">{item.gap}</p>
                        <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mt-4 mb-1">
                          Failure Impact
                        </div>
                        <p className="text-slate-700 dark:text-slate-300 leading-relaxed">{item.impact}</p>
                      </div>
                      <div>
                        <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 mb-1">
                          Hardened Fix
                        </div>
                        <p className="text-slate-800 dark:text-slate-200 leading-relaxed">{item.fix}</p>
                        <div className="text-xs font-semibold text-blue-700 dark:text-blue-400 mt-4 mb-1">
                          Acceptance Contract
                        </div>
                        <p className="text-slate-700 dark:text-slate-300 leading-relaxed font-mono text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3">
                          {item.contractRule}
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
