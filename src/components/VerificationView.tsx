import { useMemo, useState } from 'react';
import { CheckCircle2, Play, XCircle } from 'lucide-react';
import { VERIFICATION_MATRIX, type MatrixCase } from '../data/verificationMatrix';
import { runAllMockTests, type TestResult } from '../engine/testRunner';

const SUITES: ('All' | MatrixCase['suite'])[] = [
  'All',
  'i18n',
  'RTL/LTR',
  'OTP',
  'Avatar',
  'Anti-Cheat',
  'Alerts'
];

export function VerificationView() {
  const [suite, setSuite] = useState<'All' | MatrixCase['suite']>('All');
  const [results, setResults] = useState<TestResult[]>(() => runAllMockTests());
  const [lastRunAt, setLastRunAt] = useState<string>(() => new Date().toLocaleTimeString());

  const runSuite = () => {
    setResults(runAllMockTests());
    setLastRunAt(new Date().toLocaleTimeString());
  };

  const resultMap = useMemo(() => {
    const m = new Map<string, TestResult>();
    for (const r of results) m.set(r.id, r);
    return m;
  }, [results]);

  const stats = useMemo(() => {
    const passed = results.filter((r) => r.passed).length;
    const failed = results.length - passed;
    return { total: results.length, passed, failed };
  }, [results]);

  const visibleCases = useMemo(() => {
    if (suite === 'All') return VERIFICATION_MATRIX;
    return VERIFICATION_MATRIX.filter((c) => c.suite === suite);
  }, [suite]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-slate-200 dark:border-slate-800 pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
            03. Verification Matrix &amp; Runnable Mock Checks
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Executable Pre-Flight Test Suite
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
            Real TypeScript assertions running directly against this app&apos;s locale files, OTP
            state machine, avatar ownership validator, anti-cheat duel engine, and DND dispatcher.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 shrink-0">
          <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            <span className="font-semibold text-emerald-700 dark:text-emerald-400">
              {stats.passed} passed
            </span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span className={stats.failed > 0 ? 'font-semibold text-red-700 dark:text-red-400' : ''}>
              {stats.failed} failed
            </span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span>Last run {lastRunAt}</span>
          </div>
          <button
            type="button"
            onClick={runSuite}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-blue-700 hover:bg-blue-800 text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Play className="w-3.5 h-3.5" />
            Run All Checks
          </button>
        </div>
      </div>

      {/* Suite Filter */}
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 w-fit">
        {SUITES.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setSuite(s)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              suite === s
                ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-50 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      {/* Matrix Table */}
      <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 overflow-x-auto">
        <table className="w-full text-start border-collapse min-w-[780px]">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-950/60">
              <th className="py-3 px-4 text-start w-20">ID</th>
              <th className="py-3 px-4 text-start w-28">Suite</th>
              <th className="py-3 px-4 text-start">Test Case &amp; QA Steps</th>
              <th className="py-3 px-4 text-start">Runtime Assertion Output</th>
              <th className="py-3 px-4 text-end w-28">Result</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
            {visibleCases.map((tc) => {
              const r = resultMap.get(tc.automatedId);
              const passed = Boolean(r?.passed);
              return (
                <tr
                  key={tc.id}
                  className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors align-top"
                >
                  <td className="py-3.5 px-4 font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                    {tc.id}
                  </td>
                  <td className="py-3.5 px-4 text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    {tc.suite}
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="font-medium text-slate-900 dark:text-slate-100">{tc.title}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">{tc.steps}</div>
                    <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                      Expected: {tc.expected}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 font-mono text-xs text-slate-700 dark:text-slate-300 break-words max-w-[260px]">
                    {r?.detail ?? 'Pending'}
                    {r && (
                      <div className="text-[11px] text-slate-400 mt-1 tabular-nums">
                        {r.durationMs.toFixed(2)} ms
                      </div>
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-end whitespace-nowrap">
                    <span
                      className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                        passed
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-red-700 dark:text-red-400'
                      }`}
                    >
                      {passed ? (
                        <CheckCircle2 className="w-4 h-4" />
                      ) : (
                        <XCircle className="w-4 h-4" />
                      )}
                      {passed ? 'PASS' : 'FAIL'}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
