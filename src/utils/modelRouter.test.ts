import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFallbackSequence,
  classifySuggestionTaskType,
  hasComplexLogic,
  isRetryableGeminiError,
  MODEL_TIMEOUT_MS,
  safeParseJsonResponse,
  selectPrimaryModel,
  withModelTimeout,
} from './modelRouter';

test('selectPrimaryModel always selects rolling alias gemini-flash-latest with zero version hardcoding', () => {
  assert.equal(
    selectPrimaryModel('generate_code', {
      idea: 'Turn on relay when soil is dry',
      components: ['Arduino Uno', 'Soil moisture sensor', '5V Relay module', '  '],
    }),
    'gemini-flash-latest'
  );

  assert.equal(
    selectPrimaryModel('generate_code', {
      idea: 'Wi-Fi temperature dashboard',
      components: ['ESP32', 'DHT11', 'OLED', 'Buzzer'],
    }),
    'gemini-flash-latest'
  );

  assert.equal(
    selectPrimaryModel('modify_code', {
      idea: 'Blink LED',
      components: ['Arduino Uno'],
    }),
    'gemini-flash-latest'
  );

  assert.equal(
    selectPrimaryModel('explain_only', {
      idea: 'ESP32 Wi-Fi server',
      components: ['ESP32', 'OLED'],
    }),
    'gemini-flash-latest'
  );
});

test('hasComplexLogic detects ESP32, Wi-Fi, OLED, and stepper keywords accurately', () => {
  assert.equal(hasComplexLogic('Basic blink', ['Arduino Uno', 'OLED display']), true);
  assert.equal(hasComplexLogic('Basic blink', ['Arduino Uno', 'LED']), false);
});

test('buildFallbackSequence puts gemini-flash-latest first, gemini-flash-lite-latest second, without duplicates', () => {
  assert.deepEqual(buildFallbackSequence('gemini-flash-latest'), [
    'gemini-flash-latest',
    'gemini-flash-lite-latest',
  ]);

  assert.deepEqual(buildFallbackSequence('gemini-flash-lite-latest'), [
    'gemini-flash-lite-latest',
    'gemini-flash-latest',
  ]);

  assert.deepEqual(buildFallbackSequence(), [
    'gemini-flash-latest',
    'gemini-flash-lite-latest',
  ]);
});

test('withModelTimeout enforces a strict 7-second timeout and aborts stalled promises', async () => {
  assert.equal(MODEL_TIMEOUT_MS, 7000);

  const fastResult = await withModelTimeout(async () => 'ok', 200);
  assert.equal(fastResult, 'ok');

  await assert.rejects(
    () =>
      withModelTimeout(
        () => new Promise((resolve) => setTimeout(() => resolve('late'), 500)),
        50
      ),
    /timed out after 50ms/i
  );
});

test('classifySuggestionTaskType distinguishes read-only explanations from code edits', () => {
  assert.equal(classifySuggestionTaskType('Give me wiring'), 'explain_only');
  assert.equal(
    classifySuggestionTaskType('Explain real world effect'),
    'explain_only'
  );
  assert.equal(
    classifySuggestionTaskType('How do I connect the DHT11 pins?'),
    'explain_only'
  );
  assert.equal(classifySuggestionTaskType('Make code simpler'), 'modify_code');
  assert.equal(
    classifySuggestionTaskType('Make the pump run for 10 seconds longer'),
    'modify_code'
  );
  assert.equal(
    classifySuggestionTaskType('Add button debounce on pin 4'),
    'modify_code'
  );
});

test('isRetryableGeminiError detects 404, 429, timeout, and server errors', () => {
  assert.equal(
    isRetryableGeminiError(new Error('429 RESOURCE_EXHAUSTED: quota exceeded')),
    true
  );
  assert.equal(isRetryableGeminiError({ status: 404, message: 'Not Found' }), true);
  assert.equal(isRetryableGeminiError({ status: 503, message: 'Unavailable' }), true);
  assert.equal(isRetryableGeminiError(new Error('Model request timed out after 7000ms')), true);
  assert.equal(isRetryableGeminiError(new Error('API_KEY_INVALID')), false);
});

test('safeParseJsonResponse strips markdown json fences cleanly', () => {
  const parsed = safeParseJsonResponse<{ ok: boolean }>(
    '```json\n{"ok": true}\n```'
  );
  assert.deepEqual(parsed, { ok: true });
});