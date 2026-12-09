import React, { useRef } from 'react';
import { AlertCircle, Cpu, Loader2, Plus, X } from 'lucide-react';
import { getNonEmptyComponents } from '../utils/projectLogic';

interface CreateTabProps {
  idea: string;
  components: string[];
  isGenerating: boolean;
  errorMessage: string | null;
  onIdeaChange: (idea: string) => void;
  onComponentChange: (index: number, value: string) => void;
  onAddComponent: () => void;
  onRemoveComponent: (index: number) => void;
  onGenerate: () => void;
}

export function CreateTab({
  idea,
  components,
  isGenerating,
  errorMessage,
  onIdeaChange,
  onComponentChange,
  onAddComponent,
  onRemoveComponent,
  onGenerate,
}: CreateTabProps) {
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const listedCount = getNonEmptyComponents(components).length;

  const handleAddBox = () => {
    const nextIndex = components.length;
    onAddComponent();
    requestAnimationFrame(() => {
      inputRefs.current[nextIndex]?.focus();
    });
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!isGenerating) {
      onGenerate();
    }
  };

  return (
    <section
      id="panel-create"
      role="tabpanel"
      aria-labelledby="tab-create"
      className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-8"
    >
      <div className="mb-6 flex flex-col gap-1.5">
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#F4F7FC]">
          Microcontroller Code Generator
        </h1>
        <p className="text-sm text-[#8B98AD]">
          Strict hardware-first Arduino C++ (.ino) generation using only the exact parts on your bench.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-stretch">
          {/* Describe Your Idea */}
          <div className="flex flex-col rounded-2xl border border-[#232A38] bg-[#131720] p-5 lg:col-span-6">
            <div className="mb-3 flex items-baseline justify-between gap-2">
              <label
                htmlFor="project-idea-input"
                className="text-base font-semibold text-[#F4F7FC]"
              >
                Describe Your Idea
              </label>
              <span className="text-xs text-[#8B98AD]">Arduino C++ (.ino)</span>
            </div>

            <textarea
              id="project-idea-input"
              value={idea}
              onChange={(e) => onIdeaChange(e.target.value)}
              disabled={isGenerating}
              rows={6}
              placeholder="e.g., Automatic plant watering system that waters for 5 seconds when soil moisture drops below 40%"
              className="w-full flex-1 min-h-[168px] lg:min-h-[220px] resize-y rounded-xl border border-[#263043] bg-[#0B0E14] px-4 py-3 text-[15px] leading-relaxed text-[#F4F7FC] placeholder:text-[#5B677D] transition-colors focus:border-amber-400/80 focus:outline-none focus:ring-2 focus:ring-amber-400/20 disabled:opacity-60"
            />

            <p className="mt-3 text-xs leading-relaxed text-[#7E8CA3]">
              Every request passes a hardware safety check before code is written. Unsafe direct loads or missing parts are caught automatically.
            </p>
          </div>

          {/* Components I Have */}
          <div className="flex flex-col rounded-2xl border border-[#232A38] bg-[#131720] p-5 lg:col-span-6">
            <div className="mb-3 flex items-baseline justify-between gap-2">
              <h2 className="text-base font-semibold text-[#F4F7FC]">
                Components I Have
              </h2>
              <span className="font-mono text-xs text-[#8B98AD] tabular-nums">
                {listedCount} {listedCount === 1 ? 'part' : 'parts'} listed
              </span>
            </div>

            <p className="mb-4 text-xs leading-relaxed text-[#7E8CA3]">
              Type your microcontroller (Arduino Uno, ESP32, Nano, Pico, etc.) and each component you physically have. Blank boxes are ignored.
            </p>

            <div className="flex-1 space-y-2.5" data-testid="components-list">
              {components.map((component, index) => {
                const labelText = `Component ${index + 1}`;
                return (
                  <div key={index} className="flex items-center gap-2">
                    <div className="relative flex flex-1 items-center">
                      <label htmlFor={`component-input-${index}`} className="sr-only">
                        {labelText}
                      </label>
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute left-3.5 font-mono text-xs font-medium text-[#64748B] tabular-nums"
                      >
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <input
                        ref={(el) => {
                          inputRefs.current[index] = el;
                        }}
                        id={`component-input-${index}`}
                        type="text"
                        value={component}
                        onChange={(e) => onComponentChange(index, e.target.value)}
                        disabled={isGenerating}
                        placeholder={
                          index === 0
                            ? 'Component 1 (e.g., Arduino Uno)'
                            : `Component ${index + 1}`
                        }
                        className="w-full min-h-[46px] rounded-xl border border-[#263043] bg-[#0B0E14] pl-11 pr-4 py-2.5 text-[15px] text-[#F4F7FC] placeholder:text-[#5B677D] transition-colors focus:border-amber-400/80 focus:outline-none focus:ring-2 focus:ring-amber-400/20 disabled:opacity-60"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => onRemoveComponent(index)}
                      disabled={isGenerating}
                      title={`Remove component ${index + 1}`}
                      aria-label={`Remove component ${index + 1}`}
                      className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-xl border border-[#263043] bg-[#0B0E14] text-[#7E8CA3] transition-colors duration-150 hover:border-rose-500/50 hover:bg-rose-950/35 hover:text-rose-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/70 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleAddBox}
              disabled={isGenerating}
              aria-label="Add another component"
              className="mt-3 flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl border border-dashed border-[#334059] bg-[#0E121B] px-4 py-2.5 text-sm font-medium text-[#CBD5E1] transition-colors duration-150 hover:border-amber-400/60 hover:bg-[#161C29] hover:text-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/80 disabled:opacity-50"
            >
              <Plus className="h-4 w-4 text-amber-400" aria-hidden="true" />
              <span>Add Component</span>
            </button>
          </div>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-xl border border-rose-500/35 bg-rose-950/35 px-4 py-3.5 text-sm text-rose-200"
          >
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-rose-400"
              aria-hidden="true"
            />
            <span>{errorMessage}</span>
          </div>
        )}

        <div className="pt-1">
          <button
            type="submit"
            disabled={isGenerating}
            className="flex w-full min-h-[52px] items-center justify-center gap-2.5 rounded-xl bg-amber-500 px-6 py-3 text-sm sm:text-[15px] font-semibold tracking-wide text-[#0B0E14] transition-all duration-150 hover:bg-amber-400 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B0E14] disabled:cursor-not-allowed disabled:opacity-70"
          >
            {isGenerating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Evaluating Hardware &amp; Generating Code...</span>
              </>
            ) : (
              <>
                <Cpu className="h-4 w-4" aria-hidden="true" />
                <span>GENERATE CODE</span>
              </>
            )}
          </button>
        </div>
      </form>
    </section>
  );
}