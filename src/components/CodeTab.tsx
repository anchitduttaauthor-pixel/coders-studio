import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  Download,
} from 'lucide-react';
import type { Project } from '../types';
import { buildInoFilename, normalizeArduinoCode } from '../utils/projectLogic';

const COLLAPSED_LINE_LIMIT = 25;

interface CodeTabProps {
  project: Project;
  onGoToCreate: () => void;
  onGoToSuggestions: () => void;
}

export function CodeTab({
  project,
  onGoToCreate,
  onGoToSuggestions,
}: CodeTabProps) {
  const [copied, setCopied] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);

  useEffect(() => {
    setIsExpanded(false);
  }, [project.id]);

  const normalizedCode = useMemo(
    () => normalizeArduinoCode(project.code),
    [project.code]
  );

  const hasCode =
    project.codeStatus === 'generated' && normalizedCode.length > 0;
  const isBlocked = project.codeStatus === 'blocked';
  const filename = buildInoFilename(project);
  const codeLines = useMemo(
    () => (hasCode ? normalizedCode.split('\n') : []),
    [hasCode, normalizedCode]
  );

  const isLongCode = codeLines.length > COLLAPSED_LINE_LIMIT;
  const visibleLines =
    isLongCode && !isExpanded
      ? codeLines.slice(0, COLLAPSED_LINE_LIMIT)
      : codeLines;
  const hiddenLineCount = Math.max(0, codeLines.length - COLLAPSED_LINE_LIMIT);

  const handleCopy = async () => {
    if (!hasCode) return;
    try {
      await navigator.clipboard.writeText(normalizedCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback copy method for restricted webviews/APK environments
      const textarea = document.createElement('textarea');
      textarea.value = normalizedCode;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand('copy');
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
      } finally {
        document.body.removeChild(textarea);
      }
    }
  };

  const handleDownload = () => {
    if (!hasCode) return;
    const blob = new Blob([normalizedCode], {
      type: 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <section
      id="panel-code"
      role="tabpanel"
      aria-labelledby="tab-code"
      className="mx-auto flex w-full max-w-5xl flex-col px-4 py-6 sm:px-6 sm:py-8"
    >
      {/* Top Code Header & Actions */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex flex-col gap-0.5">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <h1 className="truncate font-mono text-sm sm:text-base font-medium text-[#F4F7FC]">
              {filename}
            </h1>
            {hasCode && project.codeModel && (
              <span
                className="font-mono text-xs text-[#8B98AD] whitespace-nowrap"
                data-testid="code-model-indicator"
              >
                ⚡ {project.codeModel}
              </span>
            )}
          </div>
          {hasCode && (
            <p className="font-mono text-xs text-[#6E7C94] tabular-nums">
              {codeLines.length} lines · Arduino C++
            </p>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopy}
            disabled={!hasCode}
            className="flex min-h-[44px] items-center gap-2 whitespace-nowrap shrink-0 rounded-xl border border-[#2A3346] bg-[#131720] px-3.5 py-2 text-xs sm:text-sm font-medium text-[#E6ECF5] transition-colors duration-150 hover:border-[#3D4B66] hover:bg-[#19202D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/80 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                <span className="text-emerald-300">Copied!</span>
              </>
            ) : (
              <>
                <Copy className="h-4 w-4 text-[#94A3B8]" aria-hidden="true" />
                <span>Copy Code</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleDownload}
            disabled={!hasCode}
            className="flex min-h-[44px] items-center gap-2 whitespace-nowrap shrink-0 rounded-xl bg-amber-500 px-3.5 py-2 text-xs sm:text-sm font-semibold text-[#0B0E14] transition-colors duration-150 hover:bg-amber-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Download .ino</span>
          </button>
        </div>
      </div>

      {/* Main Code Body */}
      {isBlocked ? (
        <div
          role="alert"
          className="rounded-2xl border border-amber-500/35 bg-[#161412] p-6 sm:p-8"
        >
          <div className="flex flex-col items-start gap-4 sm:flex-row">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-400">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="space-y-3">
              <h2 className="text-base sm:text-lg font-semibold text-amber-200">
                Hardware Safety Gate Triggered
              </h2>
              <p className="max-w-2xl text-sm sm:text-[15px] leading-relaxed text-[#E2E8F0]">
                Code was not generated because the current components are unsafe or incomplete. Check the Suggestions tab for details.
              </p>
              <button
                type="button"
                onClick={onGoToSuggestions}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-amber-400/40 bg-amber-500/15 px-4 py-2 text-sm font-medium text-amber-200 transition-colors hover:bg-amber-500/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
              >
                <span>Open Suggestions</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      ) : !hasCode ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-[#232A38] bg-[#131720] px-6 py-16 text-center">
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#2A3346] bg-[#0B0E14] text-[#8B98AD]">
            <Code2 className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="text-base font-semibold text-[#F4F7FC]">
            No Arduino sketch generated yet
          </h2>
          <p className="mt-1.5 max-w-md text-sm text-[#8B98AD]">
            Describe your project and list the exact components you have in the Create tab, then generate your code.
          </p>
          <button
            type="button"
            onClick={onGoToCreate}
            className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#2A3346] bg-[#1A2130] px-4 py-2 text-sm font-medium text-[#E6ECF5] transition-colors hover:border-amber-400/60 hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
          >
            <span>Go to 1. Create</span>
          </button>
        </div>
      ) : (
        <div
          className="relative overflow-hidden rounded-2xl border border-[#232A38] bg-[#0E121A]"
          data-testid="generated-code-block"
        >
          <div className="p-4 sm:p-5">
            <div
              role="region"
              aria-label="Generated Arduino C++ code"
              className="flex flex-col font-mono text-[13px] sm:text-[13.5px] leading-6 text-[#E2E8F0]"
            >
              {visibleLines.map((line, idx) => (
                <div
                  key={idx}
                  data-testid="code-line"
                  className="flex w-full items-start gap-3.5 py-[1px]"
                >
                  <span
                    aria-hidden="true"
                    className="w-8 shrink-0 select-none text-right text-xs leading-6 text-[#4A5568] tabular-nums"
                  >
                    {idx + 1}
                  </span>
                  <span className="min-w-0 flex-1 whitespace-pre-wrap break-words">
                    {line.length > 0 ? line : ' '}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {isLongCode && !isExpanded && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-[56px] h-16 bg-gradient-to-t from-[#0E121A] via-[#0E121A]/85 to-transparent"
            />
          )}

          {isLongCode && (
            <div className="border-t border-[#1E2533] bg-[#121722] px-4 py-2.5 flex items-center justify-center">
              <button
                type="button"
                aria-expanded={isExpanded}
                onClick={() => setIsExpanded((prev) => !prev)}
                className="inline-flex min-h-[40px] items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-[#2A3346] bg-[#171E2C] px-4 py-1.5 text-xs sm:text-sm font-medium text-amber-300 transition-colors duration-150 hover:border-amber-400/60 hover:bg-[#1D2638] hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/80"
              >
                {isExpanded ? (
                  <>
                    <ChevronUp className="h-4 w-4" aria-hidden="true" />
                    <span>Show Less</span>
                  </>
                ) : (
                  <>
                    <ChevronDown className="h-4 w-4" aria-hidden="true" />
                    <span>
                      Read More
                      <span className="ml-1.5 font-mono text-xs text-[#8B98AD] tabular-nums">
                        (+{hiddenLineCount} lines)
                      </span>
                    </span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

