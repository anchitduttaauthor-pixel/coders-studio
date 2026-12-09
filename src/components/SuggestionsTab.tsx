import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Loader2,
  MessageSquare,
  Send,
  Trash2,
} from 'lucide-react';
import type { SuggestionMessage } from '../types';
import { FormattedFeedback } from '../utils/markdownRenderer';
import { formatRelativeTime } from '../utils/projectLogic';

interface SuggestionsTabProps {
  messages: SuggestionMessage[];
  isLoading: boolean;
  errorMessage: string | null;
  onSendPrompt: (
    prompt: string,
    explicitTaskType?: 'modify_code' | 'explain_only'
  ) => void;
  onDeleteMessage: (messageId: string) => void;
  onClearAllMessages: () => void;
}

const QUICK_ACTIONS: {
  label: string;
  prompt: string;
  taskType: 'modify_code' | 'explain_only';
}[] = [
  {
    label: 'Give me wiring',
    prompt:
      'Give me plain-text pin-to-pin wiring connections for the exact components in my project.',
    taskType: 'explain_only',
  },
  {
    label: 'Explain real world effect',
    prompt:
      'Explain the real world hardware effect of the current sketch step by step.',
    taskType: 'explain_only',
  },
  {
    label: 'Make code simpler',
    prompt:
      'Make the Arduino C++ code simpler, cleaner, and easier for a beginner to read while keeping the exact same hardware behavior.',
    taskType: 'modify_code',
  },
];

export function SuggestionsTab({
  messages,
  isLoading,
  errorMessage,
  onSendPrompt,
  onDeleteMessage,
  onClearAllMessages,
}: SuggestionsTabProps) {
  const [inputValue, setInputValue] = useState('');
  const historyContainerRef = useRef<HTMLDivElement>(null);
  const prevCountRef = useRef(messages.length);

  useEffect(() => {
    if (messages.length > prevCountRef.current || isLoading) {
      const container = historyContainerRef.current;
      if (container) {
        container.scrollTo({
          top: container.scrollHeight,
          behavior: 'smooth',
        });
      }
    }
    prevCountRef.current = messages.length;
  }, [messages.length, isLoading]);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = inputValue.trim();
    if (!trimmed || isLoading) return;
    setInputValue('');
    onSendPrompt(trimmed);
  };

  const handleQuickAction = (
    prompt: string,
    taskType: 'modify_code' | 'explain_only'
  ) => {
    if (isLoading) return;
    setInputValue('');
    onSendPrompt(prompt, taskType);
  };

  return (
    <section
      id="panel-suggestions"
      role="tabpanel"
      aria-labelledby="tab-suggestions"
      className="mx-auto flex w-full max-w-5xl flex-col px-4 py-5 sm:px-6 sm:py-6"
    >
      {/* Top Prompt & Quick Actions Box */}
      <div className="rounded-2xl border border-[#232A38] bg-[#131720] p-4 sm:p-5">
        <form onSubmit={handleSubmit} className="flex items-stretch gap-2.5">
          <label htmlFor="suggestion-prompt-input" className="sr-only">
            Enter suggestions you want
          </label>
          <input
            id="suggestion-prompt-input"
            type="text"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            disabled={isLoading}
            placeholder="Enter suggestions you want..."
            className="min-w-0 flex-1 min-h-[46px] rounded-xl border border-[#263043] bg-[#0B0E14] px-4 py-2.5 text-[15px] text-[#F4F7FC] placeholder:text-[#5B677D] transition-colors focus:border-amber-400/80 focus:outline-none focus:ring-2 focus:ring-amber-400/20 disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={isLoading || inputValue.trim().length === 0}
            className="flex min-h-[46px] items-center justify-center gap-2 whitespace-nowrap shrink-0 rounded-xl bg-amber-500 px-4 sm:px-5 py-2.5 text-sm font-semibold text-[#0B0E14] transition-colors duration-150 hover:bg-amber-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            <span>Send</span>
          </button>
        </form>

        {/* Quick Action Buttons */}
        <div
          className="mt-3 flex flex-wrap items-center gap-2"
          aria-label="Quick suggestion actions"
        >
          {QUICK_ACTIONS.map((action) => (
            <button
              key={action.label}
              type="button"
              disabled={isLoading}
              onClick={() => handleQuickAction(action.prompt, action.taskType)}
              className="min-h-[40px] whitespace-nowrap shrink-0 rounded-xl border border-[#283246] bg-[#0E121B] px-3.5 py-2 text-xs sm:text-[13px] font-medium text-[#CBD5E1] transition-colors duration-150 hover:border-amber-400/60 hover:bg-[#171E2C] hover:text-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/80 disabled:cursor-not-allowed disabled:opacity-45"
            >
              {action.label}
            </button>
          ))}
        </div>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-3 rounded-xl border border-rose-500/35 bg-rose-950/35 px-4 py-3 text-sm text-rose-200"
        >
          <AlertCircle
            className="mt-0.5 h-4 w-4 shrink-0 text-rose-400"
            aria-hidden="true"
          />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* History Header */}
      <div className="mt-5 mb-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm">
          <h2 className="font-semibold text-[#F4F7FC]">Suggestion History</h2>
          <span className="text-[#4B5870]" aria-hidden="true">
            ·
          </span>
          <span className="font-mono text-xs text-[#8B98AD] tabular-nums">
            {messages.length} {messages.length === 1 ? 'entry' : 'entries'}
          </span>
        </div>

        <button
          type="button"
          onClick={onClearAllMessages}
          disabled={messages.length === 0 || isLoading}
          className="flex min-h-[40px] items-center gap-1.5 whitespace-nowrap shrink-0 rounded-xl border border-[#263043] bg-[#131720] px-3 py-1.5 text-xs font-medium text-[#94A3B8] transition-colors hover:border-rose-500/40 hover:text-rose-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/80 disabled:cursor-not-allowed disabled:opacity-35"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Clear All Chats</span>
        </button>
      </div>

      {/* Scrollable History List (newest at bottom) */}
      <div
        ref={historyContainerRef}
        className="max-h-[calc(100dvh-295px)] min-h-[260px] overflow-y-auto space-y-3.5 pr-1"
        data-testid="suggestions-history"
        aria-live="polite"
      >
        {messages.length === 0 && !isLoading ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-[#232A38] bg-[#131720] px-6 py-14 text-center">
            <div className="mb-3.5 flex h-11 w-11 items-center justify-center rounded-2xl border border-[#2A3346] bg-[#0B0E14] text-[#8B98AD]">
              <MessageSquare className="h-5 w-5" aria-hidden="true" />
            </div>
            <h3 className="text-sm sm:text-base font-semibold text-[#F4F7FC]">
              No suggestions yet
            </h3>
            <p className="mt-1 max-w-md text-xs sm:text-sm text-[#8B98AD]">
              Ask for plain-text wiring instructions, explain what happens on your breadboard, or request changes to update your Arduino code automatically.
            </p>
          </div>
        ) : (
          messages.map((msg, index) => {
            const isUser = msg.role === 'user';
            const cardTitle = isUser
              ? 'You'
              : msg.isSafetyDiagnostic
                ? 'Safety Gate Diagnostic'
                : 'Hardware Assistant';

            return (
              <article
                key={msg.id}
                data-testid={`message-card-${msg.role}`}
                className={`rounded-2xl border p-4 sm:p-5 ${
                  isUser
                    ? 'border-[#283348] bg-[#161C28]'
                    : msg.isSafetyDiagnostic
                      ? 'border-amber-500/35 bg-[#161412]'
                      : 'border-[#232A38] bg-[#111620]'
                }`}
              >
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                    <span
                      className={`font-semibold ${
                        isUser
                          ? 'text-[#E6ECF5]'
                          : msg.isSafetyDiagnostic
                            ? 'text-amber-300'
                            : 'text-amber-400'
                      }`}
                    >
                      {cardTitle}
                    </span>

                    {!isUser && msg.modelUsed && (
                      <>
                        <span className="text-[#4B5870]" aria-hidden="true">
                          ·
                        </span>
                        <span
                          className="font-mono text-[11px] text-[#8B98AD]"
                          data-testid="suggestion-model-indicator"
                        >
                          ⚡ {msg.modelUsed}
                        </span>
                      </>
                    )}

                    {!isUser && msg.codeWasModified && (
                      <>
                        <span className="text-[#4B5870]" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-emerald-400 font-medium">
                          Tab 2 Code updated
                        </span>
                      </>
                    )}

                    <span className="text-[#4B5870]" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-mono text-[11px] text-[#6E7C94] tabular-nums">
                      {formatRelativeTime(msg.createdAt)}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => onDeleteMessage(msg.id)}
                    aria-label={`Delete message ${index + 1} (${cardTitle})`}
                    className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-[#6E7C94] transition-colors hover:bg-[#1E2636] hover:text-rose-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/80"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                {isUser ? (
                  <p className="text-[14.5px] leading-relaxed text-[#E6ECF5] whitespace-pre-wrap">
                    {msg.content}
                  </p>
                ) : (
                  <FormattedFeedback content={msg.content} />
                )}
              </article>
            );
          })
        )}

        {isLoading && (
          <div className="flex items-center gap-3 rounded-2xl border border-[#232A38] bg-[#111620] px-4 py-4 text-sm text-[#94A3B8]">
            <Loader2
              className="h-4 w-4 shrink-0 animate-spin text-amber-400"
              aria-hidden="true"
            />
            <span>Thinking through your hardware &amp; Arduino sketch...</span>
          </div>
        )}
      </div>
    </section>
  );
}
