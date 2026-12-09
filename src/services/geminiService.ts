// src/services/geminiService.ts

import type { Project } from '../types';
import {
  buildCandidateQueue,
  CODE_GENERATION_TIMEOUT_MS,
  GeminiModelId,
  isRetriableModelError,
  ModelRoutingMetadata,
  selectPrimaryModel,
  SUGGESTION_TIMEOUT_MS,
} from '../utils/modelRouter';

const CLOUDFLARE_PROXY_URL = 'https://coders-studio-api.coders-studio.workers.dev';
const APP_CLIENT_HEADER = 'CodersStudio-v1';

export interface CodeGenerationResponse {
  isSafeAndPossible: boolean;
  diagnosticTitle: string;
  diagnosticExplanation: string;
  missingComponents: string[];
  recommendedAlternatives: string[];
  arduinoCode: string;
  explanationSummary: string;
  routing?: ModelRoutingMetadata;
}

export interface SuggestionResponse {
  codeWasModified: boolean;
  updatedCode: string;
  feedback: string;
  routing?: ModelRoutingMetadata;
}

const HARDWARE_FIRST_SYSTEM_INSTRUCTION = `You are CODERS' STUDIO, a strict hardware-first embedded systems and Arduino C++ (.ino) engineer.
You must obey these absolute physical and engineering rules:
1. STRICT COMPONENT INVENTORY: You may ONLY use the exact microcontroller and components explicitly listed by the user. NEVER assume, invent, or silently add unlisted components (such as relays, transistors, diodes, resistors, level shifters, external power supplies, motor drivers, sensors, displays, or breadboards) unless explicitly listed by the user (or built into the board itself, like LED_BUILTIN).
2. SAFETY & FEASIBILITY GATE FIRST: Before generating any Arduino code, verify whether the user's idea is physically possible and electrically safe using ONLY their listed parts:
  - Missing microcontroller (e.g., no Arduino Uno, Nano, Mega, ESP32, ESP8266, RP2040, etc.) -> UNSAFE / IMPOSSIBLE (isSafeAndPossible: false).
  - High-current inductive or heavy loads (DC motors, pumps, solenoids, fans, heaters, high-power LEDs) driven directly from microcontroller GPIO pins without a listed driver/MOSFET/transistor/relay -> UNSAFE (isSafeAndPossible: false).
  - Standard external LED without a current-limiting resistor listed -> UNSAFE (isSafeAndPossible: false), unless using the microcontroller's built-in onboard LED.
  - Missing essential components required by the user's idea (e.g., user asks for temperature display but listed no temperature sensor or no display) -> IMPOSSIBLE (isSafeAndPossible: false).
  - 5V-only sensors/modules wired improperly or incompatible voltage levels where damage would occur -> UNSAFE (isSafeAndPossible: false).
3. WHEN isSafeAndPossible IS FALSE:
  - Set "arduinoCode" to an empty string "".
  - Clearly explain in "diagnosticExplanation" why the circuit is unsafe or impossible with the current parts list.
  - List the exact missing parts needed in "missingComponents".
  - Suggest 2 to 4 genuinely safe, fun, working projects the user CAN build right now using ONLY their currently listed components in "recommendedAlternatives".
4. WHEN isSafeAndPossible IS TRUE:
  - Write clean, complete, directly compilable Arduino C++ (.ino) code in "arduinoCode" using ONLY the listed parts.
  - Include clear pin definitions at the top, non-blocking patterns where helpful, and helpful inline comments.
  - FULL-LENGTH CODE REQUIREMENT: NEVER truncate, abbreviate, summarize, or omit logic with placeholders like "// add remaining code here", "// ... rest of implementation", or "// repeat for other modes". Even if the project requires 400 to 1,000+ lines of code (complex state machines, multi-screen menus, multi-sensor fusion, custom protocols, calibration tables, or rich game/automation logic), write EVERY SINGLE LINE completely and thoroughly.
  - Set "missingComponents" and "recommendedAlternatives" to empty arrays [].`;

const SUGGESTION_SYSTEM_INSTRUCTION = `You are CODERS' STUDIO's embedded hardware assistant helping a maker refine, wire, or understand an existing Arduino C++ (.ino) sketch.
You must obey these strict rules:
1. STRICT COMPONENT INVENTORY: NEVER add hardware components that are not in the user's listed components.
2. INTENT DETECTION (CODE EDIT vs. QUESTION):
  - If the user asks to modify, improve, simplify, debug, optimize, or add a feature to the code (using only existing listed parts):
    - Set "codeWasModified": true.
    - Output the COMPLETE, FULL, compilable .ino sketch in "updatedCode" (NEVER truncate, NEVER use "// ... rest of code" placeholders, and NEVER drop existing features unless explicitly requested—preserve all 400+ lines if the sketch is large).
  - If the user is ONLY asking for wiring connections, pinouts, or an explanation of real-world behavior (e.g., "Give me wiring", "Explain real world effect"):
    - Set "codeWasModified": false.
    - Return the exact original code unchanged in "updatedCode".
3. FEEDBACK FORMAT ("feedback" field):
  - Format "feedback" cleanly in Markdown with these exact numbered sections:
    1. **What Updated in Code:** (Summarize exact changes made, or state "No code changes — read-only explanation.")
    2. **Real-World Hardware Effect:** (Explain what physically happens on the breadboard/hardware.)
    3. **Current Features:** (Bullet list of active features in the current sketch.)
  - Whenever wiring is requested or helpful, include a **Pin-to-Pin Wiring:** section inside "feedback" using clean plain-text arrows (e.g., "DHT11 VCC -> Arduino 5V"). Do NOT generate ASCII art schematics or SVG diagrams.`;

const CODE_GEN_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    isSafeAndPossible: {
      type: 'BOOLEAN',
      description: 'True only if the project is electrically safe and physically possible with ONLY the listed components.',
    },
    diagnosticTitle: {
      type: 'STRING',
      description: 'Short status title, e.g., "Hardware Verified" or "Safety Gate Blocked: Missing Motor Driver".',
    },
    diagnosticExplanation: {
      type: 'STRING',
      description: 'Detailed explanation of safety/feasibility check or hardware setup notes.',
    },
    missingComponents: {
      type: 'ARRAY',
      items: { type: 'STRING' },
      description: 'Exact missing components required to make the requested idea safe and possible.',
    },
    recommendedAlternatives: {
      type: 'ARRAY',
      items: { type: 'STRING' },
      description: '2 to 4 safe projects buildable with ONLY the currently listed components.',
    },
    arduinoCode: {
      type: 'STRING',
      description: 'Complete, compilable Arduino C++ (.ino) sketch when safe, or empty string when blocked. Never truncated.',
    },
    explanationSummary: {
      type: 'STRING',
      description: 'Concise overview of how the generated code works in the real world.',
    },
  },
  required: [
    'isSafeAndPossible',
    'diagnosticTitle',
    'diagnosticExplanation',
    'missingComponents',
    'recommendedAlternatives',
    'arduinoCode',
    'explanationSummary',
  ],
};

const SUGGESTION_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    codeWasModified: {
      type: 'BOOLEAN',
      description: 'True if the Arduino sketch was modified, false if this was a read-only question/wiring request.',
    },
    updatedCode: {
      type: 'STRING',
      description: 'The complete, compilable Arduino .ino code (updated if requested, or identical to current code if read-only). Never truncated.',
    },
    feedback: {
      type: 'STRING',
      description: 'Structured Markdown reply covering What Updated in Code, Real-World Hardware Effect, Current Features, and Pin-to-Pin Wiring if requested.',
    },
  },
  required: ['codeWasModified', 'updatedCode', 'feedback'],
};

async function fetchModelViaProxyWithTimeout(
  modelId: GeminiModelId,
  systemInstruction: string,
  userPrompt: string,
  schema: Record<string, unknown>,
  timeoutMs: number
): Promise<unknown> {
  const controller = new AbortController();
  const timeoutHandle = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(CLOUDFLARE_PROXY_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-App-Client': APP_CLIENT_HEADER,
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: modelId,
        systemInstruction,
        contents: [
          {
            role: 'user',
            parts: [{ text: userPrompt }],
          },
        ],
        responseMimeType: 'application/json',
        responseSchema: schema,
        maxOutputTokens: 65536,
        temperature: 0.2,
      }),
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      const apiMessage = data?.error || `HTTP ${response.status}`;
      const err = new Error(apiMessage) as Error & { status?: number };
      err.status = response.status;
      throw err;
    }

    const rawText: string | undefined = data?.text;

    if (!rawText) {
      throw new Error('Model returned an empty response payload.');
    }

    return JSON.parse(rawText);
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      const timeoutErr = new Error(
        `Model ${modelId} timed out after ${timeoutMs / 1000}s.`
      ) as Error & { status?: number };
      timeoutErr.status = 408;
      throw timeoutErr;
    }
    throw error;
  } finally {
    clearTimeout(timeoutHandle);
  }
}

async function callGeminiWithSmartRouting<T>(
  primaryModel: GeminiModelId,
  selectionReason: string,
  systemInstruction: string,
  userPrompt: string,
  schema: Record<string, unknown>,
  timeoutMs: number
): Promise<{ payload: T; routing: ModelRoutingMetadata }> {
  const candidates = buildCandidateQueue(primaryModel, null);
  const attemptedModels: GeminiModelId[] = [];
  let lastError: Error | null = null;

  for (let i = 0; i < candidates.length; i++) {
    const candidate = candidates[i];
    attemptedModels.push(candidate);

    try {
      const parsed = (await fetchModelViaProxyWithTimeout(
        candidate,
        systemInstruction,
        userPrompt,
        schema,
        timeoutMs
      )) as T;

      return {
        payload: parsed,
        routing: {
          selectedModel: candidate,
          attemptedModels,
          fallbackTriggered: i > 0,
          selectionReason,
          liveCatalogUsed: false,
        },
      };
    } catch (err) {
      const typedErr = err as Error & { status?: number };
      lastError = typedErr;
      const status = typeof typedErr.status === 'number' ? typedErr.status : null;
      const retriable = isRetriableModelError(status, typedErr.message || '');

      if (!retriable || i === candidates.length - 1) {
        throw new Error(
          `Coders' Studio API request failed (${candidate}): ${typedErr.message || 'Unknown error'}`
        );
      }
    }
  }

  throw lastError || new Error('All Gemini Flash fallback models failed.');
}

function isReadOnlySuggestionQuery(
  prompt: string,
  explicitTaskType?: 'modify_code' | 'explain_only'
): boolean {
  if (explicitTaskType === 'explain_only') return true;
  if (explicitTaskType === 'modify_code') return false;
  const normalized = prompt.trim().toLowerCase();
  return (
    normalized.startsWith('give me wiring') ||
    normalized.startsWith('explain real world effect') ||
    normalized.includes('pin-to-pin wiring')
  );
}

export async function generateMicrocontrollerCode(
  idea: string,
  components: string[]
): Promise<{ data: CodeGenerationResponse; modelUsed: string }> {
  const primaryModel = selectPrimaryModel(idea, components);
  const userPrompt = `PROJECT IDEA:
${idea}

EXACT COMPONENTS THE USER PHYSICALLY HAS (USE NOTHING ELSE):
${components.map((c, idx) => `${idx + 1}. ${c}`).join('\n')}

Perform the hardware safety and feasibility gate first. If safe and possible, generate the complete, full-length compilable Arduino C++ (.ino) sketch without omitting or truncating a single line. Otherwise, block code generation and provide clear safety diagnostics and safe alternatives using only the listed parts.`;

  const { payload, routing } = await callGeminiWithSmartRouting<CodeGenerationResponse>(
    primaryModel,
    'Primary rolling alias (gemini-flash-latest) via Cloudflare proxy with 30s timeout and 65,536 max output tokens',
    HARDWARE_FIRST_SYSTEM_INSTRUCTION,
    userPrompt,
    CODE_GEN_RESPONSE_SCHEMA,
    CODE_GENERATION_TIMEOUT_MS
  );

  const normalizedData: CodeGenerationResponse = {
    isSafeAndPossible: Boolean(payload?.isSafeAndPossible),
    diagnosticTitle: payload?.diagnosticTitle || 'Hardware Check Complete',
    diagnosticExplanation: payload?.diagnosticExplanation || '',
    missingComponents: Array.isArray(payload?.missingComponents) ? payload.missingComponents : [],
    recommendedAlternatives: Array.isArray(payload?.recommendedAlternatives)
      ? payload.recommendedAlternatives
      : [],
    arduinoCode: typeof payload?.arduinoCode === 'string' ? payload.arduinoCode : '',
    explanationSummary: payload?.explanationSummary || '',
    routing,
  };

  return {
    data: normalizedData,
    modelUsed: routing.selectedModel,
  };
}

export async function requestCodeSuggestion(
  project: Project,
  userRequest: string,
  explicitTaskType?: 'modify_code' | 'explain_only'
): Promise<{ data: SuggestionResponse; modelUsed: string }> {
  const cleanComponents = (project.components || [])
    .map((c) => c.trim())
    .filter((c) => c.length > 0);
  const primaryModel = selectPrimaryModel(userRequest, cleanComponents, project.code);
  const readOnly = isReadOnlySuggestionQuery(userRequest, explicitTaskType);
  const timeoutMs = readOnly ? SUGGESTION_TIMEOUT_MS : CODE_GENERATION_TIMEOUT_MS;

  const userPrompt = `USER REQUEST:
${userRequest}

TASK MODE:
${explicitTaskType === 'modify_code' ? 'MODIFY_CODE (Rewrite complete .ino sketch with requested changes)' : explicitTaskType === 'explain_only' ? 'EXPLAIN_ONLY (Do not modify code; answer question or provide plain-text pin-to-pin wiring)' : 'AUTO_DETECT'}

ORIGINAL PROJECT IDEA:
${project.idea || 'Not specified'}

EXACT COMPONENTS THE USER HAS (DO NOT ADD ANY OTHERS):
${cleanComponents.length > 0 ? cleanComponents.map((c, idx) => `${idx + 1}. ${c}`).join('\n') : 'None listed'}

CURRENT ARDUINO SKETCH (.ino):
\`\`\`cpp
${project.code || '// No code generated yet'}
\`\`\``;

  const { payload, routing } = await callGeminiWithSmartRouting<SuggestionResponse>(
    primaryModel,
    readOnly
      ? 'Read-only suggestion query via Cloudflare proxy (12s timeout)'
      : 'Full-sketch code modification via Cloudflare proxy (30s timeout, 65,536 max output tokens)',
    SUGGESTION_SYSTEM_INSTRUCTION,
    userPrompt,
    SUGGESTION_RESPONSE_SCHEMA,
    timeoutMs
  );

  const normalizedData: SuggestionResponse = {
    codeWasModified: readOnly ? false : Boolean(payload?.codeWasModified),
    updatedCode:
      typeof payload?.updatedCode === 'string' && payload.updatedCode.trim().length > 0
        ? payload.updatedCode
        : project.code || '',
    feedback: payload?.feedback || '',
    routing,
  };

  return {
    data: normalizedData,
    modelUsed: routing.selectedModel,
  };
}