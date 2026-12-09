import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STORAGE_KEY,
  buildInoFilename,
  createBlankProject,
  formatSafetyDiagnosticMessage,
  getNonEmptyComponents,
  getProjectTitle,
  loadAppState,
  normalizeArduinoCode,
  saveAppState,
  validateCreateInputs,
} from './projectLogic';

test('createBlankProject starts with exactly 1 empty component box and empty status', () => {
  const proj = createBlankProject(1000);
  assert.equal(proj.idea, '');
  assert.deepEqual(proj.components, ['']);
  assert.equal(proj.codeStatus, 'empty');
  assert.deepEqual(proj.messages, []);
});

test('getNonEmptyComponents strips whitespace and ignores blank boxes', () => {
  assert.deepEqual(
    getNonEmptyComponents(['Arduino Uno', '  ', 'DHT11 ', '', '5V Relay']),
    ['Arduino Uno', 'DHT11', '5V Relay']
  );
});

test('validateCreateInputs rejects missing idea or empty component list', () => {
  assert.equal(validateCreateInputs('', ['Arduino Uno']).valid, false);
  assert.equal(validateCreateInputs('Blink LED', ['', '   ']).valid, false);

  const ok = validateCreateInputs('Plant watering', [
    'Arduino Uno',
    '',
    'Soil sensor',
  ]);
  assert.equal(ok.valid, true);
  assert.deepEqual(ok.cleanComponents, ['Arduino Uno', 'Soil sensor']);
});

test('buildInoFilename produces clean .ino filename slug without trailing underscores', () => {
  const proj = createBlankProject();
  proj.idea = 'Automatic Plant Watering System!';
  assert.equal(buildInoFilename(proj), 'automatic_plant_watering_system.ino');

  proj.idea = 'Blink the built-in LED every 1 second and print LED state to Serial Monitor';
  const longName = buildInoFilename(proj);
  assert.equal(longName.endsWith('_.ino'), false);
  assert.equal(longName.endsWith('.ino'), true);
});

test('getProjectTitle prefers idea, falls back to components, then Untitled Project', () => {
  const p1 = createBlankProject();
  assert.equal(getProjectTitle(p1), 'Untitled Project');

  p1.components = ['ESP32', 'OLED'];
  assert.equal(getProjectTitle(p1), 'ESP32 + OLED');

  p1.idea = 'Smart weather station';
  assert.equal(getProjectTitle(p1), 'Smart weather station');
});

test('formatSafetyDiagnosticMessage formats all 3 required diagnostic sections', () => {
  const formatted = formatSafetyDiagnosticMessage({
    safetyExplanation: 'A 12V water pump draws too much current for an Arduino GPIO pin.',
    missingComponents: ['5V Relay module or N-channel MOSFET', '12V external power supply'],
    safeAlternatives: ['Onboard LED blink timer', 'Serial monitor countdown timer'],
  });

  assert.match(formatted, /1\.\s+\*\*Why It Cannot Be Built Safely or Functionally:\*\*/);
  assert.match(formatted, /2\.\s+\*\*Exact Missing Components Needed:\*\*/);
  assert.match(formatted, /3\.\s+\*\*Safe Alternatives You Can Build Right Now:\*\*/);
  assert.match(formatted, /5V Relay module or N-channel MOSFET/);
});

test('saveAppState and loadAppState persist full project state across reloads', () => {
  const memory = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => memory.get(k) ?? null,
    setItem: (k: string, v: string) => {
      memory.set(k, v);
    },
  };

  const proj = createBlankProject(2000);
  proj.idea = 'Garage door alert';
  proj.components = ['Arduino Nano', 'HC-SR04', 'Active Buzzer', ''];
  proj.code = 'void setup() {}\nvoid loop() {}';
  proj.codeStatus = 'generated';
  proj.codeModel = 'gemini-3.6-flash';
  proj.messages = [
    {
      id: 'm1',
      role: 'user',
      content: 'Give me wiring',
      createdAt: 2010,
    },
    {
      id: 'm2',
      role: 'assistant',
      content: 'HC-SR04 VCC -> 5V',
      createdAt: 2020,
      modelUsed: 'gemini-3.5-flash-lite',
    },
  ];

  saveAppState(
    {
      projects: [proj],
      activeProjectId: proj.id,
      activeTab: 'code',
    },
    mockStorage
  );

  assert.equal(memory.has(STORAGE_KEY), true);
  const loaded = loadAppState(mockStorage);
  assert.equal(loaded.activeTab, 'code');
  assert.equal(loaded.activeProjectId, proj.id);
  assert.equal(loaded.projects.length, 1);
  assert.equal(loaded.projects[0].idea, 'Garage door alert');
  assert.deepEqual(loaded.projects[0].components, [
    'Arduino Nano',
    'HC-SR04',
    'Active Buzzer',
    '',
  ]);
  assert.equal(loaded.projects[0].messages.length, 2);
});

test('normalizeArduinoCode preserves normal multi-line code and C++ string newlines', () => {
  const input = [
    'const int LED_PIN = 13;',
    '',
    'void setup() {',
    '  Serial.begin(9600);',
    '  Serial.print("Ready\\n");',
    '}',
  ].join('\n');

  assert.equal(normalizeArduinoCode(input), input);
});

test('normalizeArduinoCode unescapes double-escaped literal newlines outside quotes', () => {
  const doubleEscaped =
    'const int LED_PIN = 13;\\nvoid setup() {\\n  Serial.print("Hello\\n");\\n  pinMode(LED_PIN, OUTPUT);\\n}';
  const normalized = normalizeArduinoCode(doubleEscaped);
  const lines = normalized.split('\n');

  assert.equal(lines.length, 5);
  assert.equal(lines[0], 'const int LED_PIN = 13;');
  assert.equal(lines[2], '  Serial.print("Hello\\n");');
});

test('normalizeArduinoCode splits single-line minified Arduino code into indented lines without breaking for loops', () => {
  const minified =
    '#include <DHT.h> const int PIN = 2; void setup() { pinMode(PIN, INPUT); Serial.begin(9600); } void loop() { for (int i = 0; i < 3; i++) { delay(100); } }';
  const normalized = normalizeArduinoCode(minified);
  const lines = normalized.split('\n');

  assert.ok(lines.length >= 8, `expected >= 8 lines, got ${lines.length}`);
  assert.equal(lines[0], '#include <DHT.h>');
  assert.ok(lines.some((line) => line.includes('for (int i = 0; i < 3; i++) {')));
  assert.ok(lines.some((line) => line.trim() === 'delay(100);'));
});

