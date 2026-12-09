export type TabId = 'create' | 'code' | 'suggestions';

export type CodeStatus = 'empty' | 'generated' | 'blocked';

export type TaskType = 'generate_code' | 'modify_code' | 'explain_only';

export type GeminiModelId =
  | 'gemini-flash-latest'
  | 'gemini-flash-lite-latest'
  | (string & {});

export interface ComplexityContext {
  idea: string;
  components: string[];
  systemInstruction?: string;
}

export interface SuggestionMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
  modelUsed?: string;
  codeWasModified?: boolean;
  isSafetyDiagnostic?: boolean;
}

export interface Project {
  id: string;
  idea: string;
  components: string[];
  code: string;
  codeStatus: CodeStatus;
  codeModel?: string;
  messages: SuggestionMessage[];
  createdAt: number;
  updatedAt: number;
}

export interface PersistedAppState {
  projects: Project[];
  activeProjectId: string;
  activeTab: TabId;
}

export interface GenerateCodeAIResponse {
  isSafeAndPossible: boolean;
  arduinoCode: string;
  safetyExplanation: string;
  missingComponents: string[];
  safeAlternatives: string[];
}

export interface SuggestionAIResponse {
  codeWasModified: boolean;
  updatedCode: string;
  feedback: string;
}

export interface SmartRoutingResult<T> {
  data: T;
  modelUsed: GeminiModelId;
  attemptedModels: GeminiModelId[];
}