import type {
  GenerateCodeAIResponse,
  PersistedAppState,
  Project,
  TabId,
} from '../types';

export const STORAGE_KEY = 'microcontroller_code_generator_state_v1';

export function generateId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export function createBlankProject(now = Date.now()): Project {
  return {
    id: generateId('proj'),
    idea: '',
    components: [''],
    code: '',
    codeStatus: 'empty',
    messages: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function getNonEmptyComponents(components: string[]): string[] {
  return components
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

export function getProjectTitle(project: Project): string {
  const trimmedIdea = project.idea.trim();
  if (trimmedIdea.length > 0) {
    return trimmedIdea.length > 56
      ? `${trimmedIdea.slice(0, 53).trimEnd()}...`
      : trimmedIdea;
  }

  const nonEmpty = getNonEmptyComponents(project.components);
  if (nonEmpty.length > 0) {
    const joined = nonEmpty.slice(0, 3).join(' + ');
    return joined.length > 56 ? `${joined.slice(0, 53).trimEnd()}...` : joined;
  }

  return 'Untitled Project';
}

export function buildInoFilename(project: Project): string {
  const baseSource =
    project.idea.trim() ||
    getNonEmptyComponents(project.components).slice(0, 2).join('_') ||
    'microcontroller_sketch';

  const slug = baseSource
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 42)
    .replace(/_+$/, '');

  return `${slug || 'microcontroller_sketch'}.ino`;
}

/**
 * Unescapes literal \n / \t sequences outside of quoted C++ string/char literals
 * when an AI JSON payload double-escapes newlines.
 */
function unescapeOutsideQuotes(code: string): string {
  let out = '';
  let inDouble = false;
  let inSingle = false;

  for (let i = 0; i < code.length; i++) {
    const ch = code[i];
    const next = code[i + 1];

    if (inDouble) {
      out += ch;
      if (ch === '\\' && next !== undefined) {
        out += next;
        i++;
      } else if (ch === '"') {
        inDouble = false;
      }
      continue;
    }

    if (inSingle) {
      out += ch;
      if (ch === '\\' && next !== undefined) {
        out += next;
        i++;
      } else if (ch === "'") {
        inSingle = false;
      }
      continue;
    }

    if (ch === '"') {
      inDouble = true;
      out += ch;
      continue;
    }

    if (ch === "'") {
      inSingle = true;
      out += ch;
      continue;
    }

    if (ch === '\\' && next === 'n') {
      out += '\n';
      i++;
      continue;
    }

    if (ch === '\\' && next === 't') {
      out += '  ';
      i++;
      continue;
    }

    if (ch === '\\' && next === 'r') {
      i++;
      continue;
    }

    out += ch;
  }

  return out;
}

/**
 * Formats single-line / minified Arduino C++ code into readable indented lines
 * while respecting strings, comments, preprocessor directives, and for(...) headers.
 */
function formatSingleLineArduinoCpp(code: string): string {
  // Put #include / #define directives on their own lines if packed together
  const withDirectives = code
    .replace(/(#include\s*(?:<[^>]+>|"[^"]+"))\s*/g, '$1\n')
    .replace(/(#define\s+\S+\s+[^\n;#{}]+?)(?=\s+(?:#|const|int|long|unsigned|float|double|bool|char|byte|String|void|uint\d+_t|struct|class))/g, '$1\n');

  let out = '';
  let indent = 0;
  let inDouble = false;
  let inSingle = false;
  let inLineComment = false;
  let inBlockComment = false;
  let parenDepth = 0;
  let afterForKeyword = false;

  const pushIndent = () => '  '.repeat(Math.max(0, indent));

  for (let i = 0; i < withDirectives.length; i++) {
    const ch = withDirectives[i];
    const next = withDirectives[i + 1];

    if (inLineComment) {
      out += ch;
      if (ch === '\n') {
        inLineComment = false;
      }
      continue;
    }

    if (inBlockComment) {
      out += ch;
      if (ch === '*' && next === '/') {
        out += '/';
        i++;
        inBlockComment = false;
      }
      continue;
    }

    if (inDouble) {
      out += ch;
      if (ch === '\\' && next !== undefined) {
        out += next;
        i++;
      } else if (ch === '"') {
        inDouble = false;
      }
      continue;
    }

    if (inSingle) {
      out += ch;
      if (ch === '\\' && next !== undefined) {
        out += next;
        i++;
      } else if (ch === "'") {
        inSingle = false;
      }
      continue;
    }

    if (ch === '/' && next === '/') {
      inLineComment = true;
      out += '//';
      i++;
      continue;
    }

    if (ch === '/' && next === '*') {
      inBlockComment = true;
      out += '/*';
      i++;
      continue;
    }

    if (ch === '"') {
      inDouble = true;
      out += ch;
      continue;
    }

    if (ch === "'") {
      inSingle = true;
      out += ch;
      continue;
    }

    // Track `for (...)` so semicolons inside a for header stay on the same line
    if (
      ch === 'f' &&
      withDirectives.slice(i, i + 3) === 'for' &&
      (i === 0 || !/[a-zA-Z0-9_]/.test(withDirectives[i - 1])) &&
      !/[a-zA-Z0-9_]/.test(withDirectives[i + 3] ?? '')
    ) {
      afterForKeyword = true;
    }

    if (ch === '(') {
      parenDepth++;
      out += ch;
      continue;
    }

    if (ch === ')') {
      parenDepth = Math.max(0, parenDepth - 1);
      if (parenDepth === 0) {
        afterForKeyword = false;
      }
      out += ch;
      continue;
    }

    if (ch === '{') {
      out = out.trimEnd() + ' {\n';
      indent++;
      out += pushIndent();
      while (withDirectives[i + 1] === ' ' || withDirectives[i + 1] === '\t') {
        i++;
      }
      continue;
    }

    if (ch === '}') {
      indent = Math.max(0, indent - 1);
      out = out.trimEnd() + '\n' + pushIndent() + '}';
      const upcoming = withDirectives.slice(i + 1).trimStart();
      if (upcoming.startsWith(';')) {
        // e.g. struct Foo { ... };
        continue;
      }
      out += '\n' + pushIndent();
      while (withDirectives[i + 1] === ' ' || withDirectives[i + 1] === '\t') {
        i++;
      }
      continue;
    }

    if (ch === ';' && !(afterForKeyword && parenDepth > 0)) {
      out += ';\n' + pushIndent();
      while (withDirectives[i + 1] === ' ' || withDirectives[i + 1] === '\t') {
        i++;
      }
      continue;
    }

    if (ch === '\n') {
      out = out.trimEnd() + '\n' + pushIndent();
      while (withDirectives[i + 1] === ' ' || withDirectives[i + 1] === '\t') {
        i++;
      }
      continue;
    }

    out += ch;
  }

  return out
    .split('\n')
    .map((line) => line.trimEnd())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function normalizeArduinoCode(rawCode: string): string {
  if (!rawCode) return '';

  let cleaned = rawCode
    .trim()
    .replace(/^```(?:cpp|c\+\+|ino|arduino)?\s*\n?/i, '')
    .replace(/\n?```\s*$/i, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .trim();

  if (!cleaned) return '';

  // Fix double-escaped literal \n sequences outside quoted strings
  const realLineCount = cleaned.split('\n').length;
  const escapedNewlineMatches = cleaned.match(/\\n/g)?.length ?? 0;
  if (realLineCount <= 3 && escapedNewlineMatches >= 2) {
    cleaned = unescapeOutsideQuotes(cleaned);
  }

  // If the sketch is still squashed onto 1-3 very long lines, pretty-print it line by line
  const lines = cleaned.split('\n');
  const statementCount = (cleaned.match(/[;{}]/g) ?? []).length;
  if (lines.length <= 3 && cleaned.length > 80 && statementCount >= 4) {
    cleaned = formatSingleLineArduinoCpp(cleaned);
  }

  return cleaned.trim();
}

export function validateCreateInputs(
  idea: string,
  components: string[]
): { valid: boolean; error?: string; cleanComponents: string[] } {
  const trimmedIdea = idea.trim();
  const cleanComponents = getNonEmptyComponents(components);

  if (!trimmedIdea) {
    return {
      valid: false,
      error: 'Please describe your project idea before generating code.',
      cleanComponents,
    };
  }

  if (cleanComponents.length === 0) {
    return {
      valid: false,
      error:
        'Please enter at least one component (including your microcontroller, e.g., Arduino Uno or ESP32).',
      cleanComponents,
    };
  }

  return {
    valid: true,
    cleanComponents,
  };
}

export function formatSafetyDiagnosticMessage(
  result: Pick<
    GenerateCodeAIResponse,
    'safetyExplanation' | 'missingComponents' | 'safeAlternatives'
  >
): string {
  const reason =
    result.safetyExplanation?.trim() ||
    'This build is not physically safe or functional with the listed components alone.';

  const missingLines =
    result.missingComponents && result.missingComponents.length > 0
      ? result.missingComponents.map((item) => `- ${item.trim()}`).join('\n')
      : '- A compatible microcontroller and required driver/protection hardware.';

  const alternativeLines =
    result.safeAlternatives && result.safeAlternatives.length > 0
      ? result.safeAlternatives.map((item) => `- ${item.trim()}`).join('\n')
      : '- Basic serial diagnostic test or onboard LED status indicator using your current board.';

  return [
    `1. **Why It Cannot Be Built Safely or Functionally:**\n${reason}`,
    `2. **Exact Missing Components Needed:**\n${missingLines}`,
    `3. **Safe Alternatives You Can Build Right Now:**\n${alternativeLines}`,
  ].join('\n\n');
}

function isValidTab(value: unknown): value is TabId {
  return value === 'create' || value === 'code' || value === 'suggestions';
}

function sanitizeProject(raw: unknown): Project | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<Project>;
  if (typeof obj.id !== 'string' || !obj.id) return null;

  const rawComponents = Array.isArray(obj.components)
    ? obj.components.map((c) => (typeof c === 'string' ? c : ''))
    : [''];

  const components = rawComponents.length > 0 ? rawComponents : [''];
  const code = typeof obj.code === 'string' ? obj.code : '';
  const codeStatus =
    obj.codeStatus === 'generated' ||
    obj.codeStatus === 'blocked' ||
    obj.codeStatus === 'empty'
      ? obj.codeStatus
      : code.trim().length > 0
        ? 'generated'
        : 'empty';

  const messages = Array.isArray(obj.messages)
    ? obj.messages
        .filter(
          (m) =>
            m &&
            typeof m === 'object' &&
            typeof m.id === 'string' &&
            (m.role === 'user' || m.role === 'assistant') &&
            typeof m.content === 'string'
        )
        .map((m) => ({
          id: m.id,
          role: m.role,
          content: m.content,
          createdAt: typeof m.createdAt === 'number' ? m.createdAt : Date.now(),
          modelUsed: typeof m.modelUsed === 'string' ? m.modelUsed : undefined,
          codeWasModified:
            typeof m.codeWasModified === 'boolean'
              ? m.codeWasModified
              : undefined,
          isSafetyDiagnostic:
            typeof m.isSafetyDiagnostic === 'boolean'
              ? m.isSafetyDiagnostic
              : undefined,
        }))
    : [];

  return {
    id: obj.id,
    idea: typeof obj.idea === 'string' ? obj.idea : '',
    components,
    code,
    codeStatus,
    codeModel: typeof obj.codeModel === 'string' ? obj.codeModel : undefined,
    messages,
    createdAt: typeof obj.createdAt === 'number' ? obj.createdAt : Date.now(),
    updatedAt: typeof obj.updatedAt === 'number' ? obj.updatedAt : Date.now(),
  };
}

export function createInitialAppState(): PersistedAppState {
  const first = createBlankProject();
  return {
    projects: [first],
    activeProjectId: first.id,
    activeTab: 'create',
  };
}

export function loadAppState(storage?: Pick<Storage, 'getItem'>): PersistedAppState {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    if (!store) return createInitialAppState();

    const raw = store.getItem(STORAGE_KEY);
    if (!raw) return createInitialAppState();

    const parsed = JSON.parse(raw) as Partial<PersistedAppState>;
    const projects = Array.isArray(parsed.projects)
      ? parsed.projects
          .map(sanitizeProject)
          .filter((item): item is Project => item !== null)
      : [];

    if (projects.length === 0) {
      return createInitialAppState();
    }

    const activeExists = projects.some((p) => p.id === parsed.activeProjectId);
    const activeProjectId = activeExists
      ? (parsed.activeProjectId as string)
      : projects[0].id;

    const activeTab: TabId = isValidTab(parsed.activeTab)
      ? parsed.activeTab
      : 'create';

    return {
      projects,
      activeProjectId,
      activeTab,
    };
  } catch {
    return createInitialAppState();
  }
}

export function saveAppState(
  state: PersistedAppState,
  storage?: Pick<Storage, 'setItem'>
): void {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    if (!store) return;
    store.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota/storage errors gracefully
  }
}

export function formatRelativeTime(timestamp: number, now = Date.now()): string {
  const diffSec = Math.max(0, Math.floor((now - timestamp) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  return new Date(timestamp).toLocaleDateString();
}
