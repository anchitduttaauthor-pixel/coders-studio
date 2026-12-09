import React from 'react';

function renderInlineFormatting(text: string): React.ReactNode[] {
  const tokens: React.ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyCounter = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }

    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      tokens.push(
        <strong
          key={`b-${keyCounter++}`}
          className="font-semibold text-[#F4F7FC]"
        >
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      tokens.push(
        <code
          key={`c-${keyCounter++}`}
          className="rounded bg-[#0B0E14] px-1.5 py-0.5 font-mono text-[13px] text-amber-300 border border-[#232A38]"
        >
          {token.slice(1, -1)}
        </code>
      );
    }

    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }

  return tokens;
}

function isWiringLine(line: string): boolean {
  return /.+\s*(?:->|→)\s*.+/.test(line.trim()) && !line.trim().startsWith('- ');
}

export function FormattedFeedback({ content }: { content: string }) {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];

  let i = 0;
  while (i < lines.length) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Group consecutive plain-text wiring lines (e.g. "DHT11 VCC -> 5V")
    if (isWiringLine(trimmed)) {
      const wiringLines: string[] = [];
      while (i < lines.length && isWiringLine(lines[i].trim())) {
        wiringLines.push(lines[i].trim());
        i++;
      }

      blocks.push(
        <div
          key={`wire-${i}`}
          className="my-2.5 rounded-xl bg-[#0B0E14] border border-[#232A38] px-3.5 py-3 font-mono text-[13px] leading-relaxed text-[#E6ECF5] overflow-x-auto"
        >
          {wiringLines.map((wire, idx) => {
            const parts = wire.split(/\s*(?:->|→)\s*/);
            if (parts.length === 2) {
              return (
                <div
                  key={idx}
                  className="flex flex-wrap items-center gap-2 py-0.5"
                >
                  <span className="text-[#E6ECF5]">{parts[0]}</span>
                  <span className="text-amber-400 select-none" aria-hidden="true">
                    -&gt;
                  </span>
                  <span className="text-emerald-300">{parts[1]}</span>
                </div>
              );
            }
            return (
              <div key={idx} className="py-0.5">
                {wire}
              </div>
            );
          })}
        </div>
      );
      continue;
    }

    // Group consecutive bullet lines
    if (/^[-*•]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ''));
        i++;
      }

      blocks.push(
        <ul
          key={`ul-${i}`}
          className="my-2 space-y-1.5 pl-4 text-[14px] leading-relaxed text-[#CBD5E1] list-disc marker:text-amber-500/80"
        >
          {items.map((item, idx) => (
            <li key={idx}>{renderInlineFormatting(item)}</li>
          ))}
        </ul>
      );
      continue;
    }

    // Numbered section headers (e.g., "1. **What Updated in Code:** ...")
    const numberedMatch = trimmed.match(/^(\d+)\.\s+(.*)$/);
    if (numberedMatch) {
      const [, num, rest] = numberedMatch;
      blocks.push(
        <div
          key={`num-${i}`}
          className="mt-3 first:mt-0 text-[14.5px] leading-relaxed text-[#D8E1EE]"
        >
          <span className="mr-1.5 font-mono text-xs font-semibold text-amber-400 tabular-nums">
            {num}.
          </span>
          {renderInlineFormatting(rest)}
        </div>
      );
      i++;
      continue;
    }

    // Standard paragraph line
    blocks.push(
      <p
        key={`p-${i}`}
        className="my-1.5 text-[14.5px] leading-relaxed text-[#CBD5E1]"
      >
        {renderInlineFormatting(trimmed)}
      </p>
    );
    i++;
  }

  return <div className="space-y-1">{blocks}</div>;
}
