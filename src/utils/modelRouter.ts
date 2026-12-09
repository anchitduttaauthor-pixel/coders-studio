
export type GeminiModelId =
  | 'gemini-flash-latest'
  | 'gemini-flash-lite-latest'
  | (string & {});

export interface ModelRoutingMetadata {
  selectedModel: GeminiModelId;
  attemptedModels: GeminiModelId[];
  fallbackTriggered: boolean;
  selectionReason: string;
  liveCatalogUsed: boolean;
}

const LIVE_MODELS_CACHE_KEY = 'coders_studio_live_models_v2';
const LIVE_MODELS_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // Refresh once every 24h

// Generous timeout for 400–1,000+ line sketches so complex code never aborts mid-stream
export const CODE_GENERATION_TIMEOUT_MS = 30000; // 30 seconds
// Fast timeout for wiring & Q&A suggestions
export const SUGGESTION_TIMEOUT_MS = 12000; // 12 seconds
// Backwards-compatible export for existing unit tests
export const MODEL_TIMEOUT_MS = CODE_GENERATION_TIMEOUT_MS;

// Strict priority order: gemini-flash-latest FIRST, gemini-flash-lite-latest SECOND
export const ROLLING_MODEL_ALIASES: readonly GeminiModelId[] = [
  'gemini-flash-latest',
  'gemini-flash-lite-latest',
] as const;

export const FALLBACK_MODEL_CHAIN: readonly GeminiModelId[] = [
  'gemini-flash-latest',
  'gemini-flash-lite-latest',
] as const;

interface LiveModelCachePayload {
  fetchedAt: number;
  models: GeminiModelId[];
}

interface GoogleModelListItem {
  name?: string;
  supportedGenerationMethods?: string[];
}

export function selectPrimaryModel(
  _prompt: string,
  _components: string[],
  _existingCode?: string
): GeminiModelId {
  return 'gemini-flash-latest';
}

export function isRetriableModelError(status: number | null, message: string): boolean {
  if (status === 400 || status === 401 || status === 403) {
    return false;
  }
  if (status === 404 || status === 408 || status === 429) {
    return true;
  }
  if (status !== null && status >= 500 && status <= 599) {
    return true;
  }

  const normalized = message.toLowerCase();
  return (
    normalized.includes('not found') ||
    normalized.includes('is not supported for generatecontent') ||
    normalized.includes('deprecated') ||
    normalized.includes('retired') ||
    normalized.includes('quota') ||
    normalized.includes('rate limit') ||
    normalized.includes('resource exhausted') ||
    normalized.includes('overloaded') ||
    normalized.includes('unavailable') ||
    normalized.includes('timed out') ||
    normalized.includes('timeout') ||
    normalized.includes('abort') ||
    normalized.includes('failed to fetch') ||
    normalized.includes('networkerror')
  );
}

export function filterAndRankFlashModels(rawModels: GoogleModelListItem[]): GeminiModelId[] {
  const validFlashNames = rawModels
    .filter((item) => {
      const name = (item.name || '').toLowerCase();
      const methods = item.supportedGenerationMethods || [];
      return (
        name.startsWith('models/gemini-') &&
        name.includes('flash') &&
        !name.includes('embedding') &&
        !name.includes('vision') &&
        !name.includes('image') &&
        !name.includes('audio') &&
        !name.includes('tts') &&
        !name.includes('2.0-flash') &&
        !name.includes('1.5-') &&
        !name.includes('1.0-') &&
        methods.includes('generateContent')
      );
    })
    .map((item) => (item.name || '').replace(/^models\//, '') as GeminiModelId);

  const unique = Array.from(new Set(validFlashNames));

  const scoreModel = (id: string): number => {
    if (id === 'gemini-flash-latest') return 1000;
    if (id === 'gemini-flash-lite-latest') return 900;

    let score = 0;
    const versionMatch = id.match(/gemini-(\d+(?:\.\d+)?)/);
    if (versionMatch) {
      score += parseFloat(versionMatch[1]) * 100;
    }
    if (!id.includes('lite')) score += 25;
    if (!id.includes('preview') && !id.includes('exp')) score += 10;
    return score;
  };

  return unique.sort((a, b) => scoreModel(b) - scoreModel(a));
}

export function getCachedLiveModels(): GeminiModelId[] | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(LIVE_MODELS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LiveModelCachePayload;
    if (!parsed || !Array.isArray(parsed.models) || parsed.models.length === 0) return null;
    if (Date.now() - parsed.fetchedAt > LIVE_MODELS_CACHE_TTL_MS) return null;
    return parsed.models;
  } catch {
    return null;
  }
}

export function setCachedLiveModels(models: GeminiModelId[]): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage || models.length === 0) return;
    const payload: LiveModelCachePayload = {
      fetchedAt: Date.now(),
      models,
    };
    window.localStorage.setItem(LIVE_MODELS_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

export function buildCandidateQueue(
  primaryModel: GeminiModelId,
  liveModels: GeminiModelId[] | null
): GeminiModelId[] {
  const ordered: GeminiModelId[] = [primaryModel, ...ROLLING_MODEL_ALIASES];

  if (liveModels && liveModels.length > 0) {
    ordered.push(...liveModels);
  }

  return Array.from(new Set(ordered));
}