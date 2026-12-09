import React, { useEffect, useMemo, useState } from 'react';
import { CodeTab } from './components/CodeTab';
import { CreateTab } from './components/CreateTab';
import { SavedProjectsDrawer } from './components/SavedProjectsDrawer';
import { SuggestionsTab } from './components/SuggestionsTab';
import { TopBar } from './components/TopBar';
import {
  generateMicrocontrollerCode,
  requestCodeSuggestion,
} from './services/geminiService';
import type { PersistedAppState, Project, TabId } from './types';
import {
  createBlankProject,
  formatSafetyDiagnosticMessage,
  generateId,
  loadAppState,
  normalizeArduinoCode,
  saveAppState,
  validateCreateInputs,
} from './utils/projectLogic';
import { checkForAppUpdate, type UpdateInfo } from './utils/updateChecker';

export default function App() {
  const [appState, setAppState] = useState<PersistedAppState>(() =>
    loadAppState()
  );
  const [savedDrawerOpen, setSavedDrawerOpen] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [isSuggesting, setIsSuggesting] = useState(false);
  const [suggestionError, setSuggestionError] = useState<string | null>(null);
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [dismissedUpdate, setDismissedUpdate] = useState(false);

  // Persist every state change automatically to localStorage
  useEffect(() => {
    saveAppState(appState);
  }, [appState]);

  // Check GitHub Releases for a newer version on app startup
  useEffect(() => {
    let active = true;
    checkForAppUpdate().then((info) => {
      if (active && info?.hasUpdate) {
        setUpdateInfo(info);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const activeProject: Project = useMemo(() => {
    return (
      appState.projects.find((p) => p.id === appState.activeProjectId) ??
      appState.projects[0]
    );
  }, [appState.projects, appState.activeProjectId]);

  const updateProjectById = (
    projectId: string,
    updater: (project: Project) => Project
  ) => {
    setAppState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId ? updater(p) : p
      ),
    }));
  };

  const handleSelectTab = (tab: TabId) => {
    setAppState((prev) => ({ ...prev, activeTab: tab }));
  };

  const handleIdeaChange = (idea: string) => {
    setCreateError(null);
    updateProjectById(activeProject.id, (p) => ({
      ...p,
      idea,
      updatedAt: Date.now(),
    }));
  };

  const handleComponentChange = (index: number, value: string) => {
    setCreateError(null);
    updateProjectById(activeProject.id, (p) => {
      const next = [...p.components];
      next[index] = value;
      return {
        ...p,
        components: next,
        updatedAt: Date.now(),
      };
    });
  };

  const handleAddComponent = () => {
    updateProjectById(activeProject.id, (p) => ({
      ...p,
      components: [...p.components, ''],
      updatedAt: Date.now(),
    }));
  };

  const handleRemoveComponent = (index: number) => {
    setCreateError(null);
    updateProjectById(activeProject.id, (p) => {
      const next = p.components.filter((_, idx) => idx !== index);
      return {
        ...p,
        components: next.length > 0 ? next : [''],
        updatedAt: Date.now(),
      };
    });
  };

  const handleNewProject = () => {
    const fresh = createBlankProject();
    setCreateError(null);
    setSuggestionError(null);
    setAppState((prev) => ({
      projects: [fresh, ...prev.projects],
      activeProjectId: fresh.id,
      activeTab: 'create',
    }));
  };

  const handleSelectProject = (projectId: string) => {
    setCreateError(null);
    setSuggestionError(null);
    setAppState((prev) => ({
      ...prev,
      activeProjectId: projectId,
    }));
  };

  const handleDeleteProject = (projectId: string) => {
    setAppState((prev) => {
      const remaining = prev.projects.filter((p) => p.id !== projectId);
      if (remaining.length === 0) {
        const fresh = createBlankProject();
        return {
          projects: [fresh],
          activeProjectId: fresh.id,
          activeTab: 'create',
        };
      }
      const nextActiveId =
        prev.activeProjectId === projectId
          ? remaining[0].id
          : prev.activeProjectId;

      return {
        ...prev,
        projects: remaining,
        activeProjectId: nextActiveId,
      };
    });
  };

  const handleGenerateCode = async () => {
    const validation = validateCreateInputs(
      activeProject.idea,
      activeProject.components
    );

    if (!validation.valid) {
      setCreateError(validation.error ?? 'Please fill in your idea and components.');
      return;
    }

    const targetProjectId = activeProject.id;
    setCreateError(null);
    setIsGenerating(true);

    try {
      const { data, modelUsed } = await generateMicrocontrollerCode(
        activeProject.idea,
        validation.cleanComponents
      );

      if (data.isSafeAndPossible && data.arduinoCode.trim().length > 0) {
        const formattedCode = normalizeArduinoCode(data.arduinoCode);
        setAppState((prev) => ({
          ...prev,
          activeTab:
            prev.activeProjectId === targetProjectId ? 'code' : prev.activeTab,
          projects: prev.projects.map((p) =>
            p.id === targetProjectId
              ? {
                  ...p,
                  code: formattedCode,
                  codeStatus: 'generated',
                  codeModel: modelUsed,
                  updatedAt: Date.now(),
                }
              : p
          ),
        }));
      } else {
        const diagnosticText = formatSafetyDiagnosticMessage(data);
        const diagnosticMessage = {
          id: generateId('msg'),
          role: 'assistant' as const,
          content: diagnosticText,
          createdAt: Date.now(),
          modelUsed,
          isSafetyDiagnostic: true,
        };

        setAppState((prev) => ({
          ...prev,
          activeTab:
            prev.activeProjectId === targetProjectId
              ? 'suggestions'
              : prev.activeTab,
          projects: prev.projects.map((p) =>
            p.id === targetProjectId
              ? {
                  ...p,
                  code: '',
                  codeStatus: 'blocked',
                  codeModel: undefined,
                  messages: [...p.messages, diagnosticMessage],
                  updatedAt: Date.now(),
                }
              : p
          ),
        }));
      }
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Failed to generate code. Please try again.';
      setCreateError(message);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSendSuggestion = async (
    promptText: string,
    explicitTaskType?: 'modify_code' | 'explain_only'
  ) => {
    const trimmed = promptText.trim();
    if (!trimmed) return;

    const targetProjectId = activeProject.id;
    const projectSnapshot: Project = {
      ...activeProject,
      messages: [...activeProject.messages],
    };

    const userMessage = {
      id: generateId('msg'),
      role: 'user' as const,
      content: trimmed,
      createdAt: Date.now(),
    };

    setSuggestionError(null);
    updateProjectById(targetProjectId, (p) => ({
      ...p,
      messages: [...p.messages, userMessage],
      updatedAt: Date.now(),
    }));

    setIsSuggesting(true);

    try {
      const { data, modelUsed } = await requestCodeSuggestion(
        projectSnapshot,
        trimmed,
        explicitTaskType
      );

      const didUpdateCode =
        Boolean(data.codeWasModified) &&
        typeof data.updatedCode === 'string' &&
        data.updatedCode.trim().length > 0;

      const assistantMessage = {
        id: generateId('msg'),
        role: 'assistant' as const,
        content:
          data.feedback?.trim() ||
          '1. **What Updated in Code:** Completed your request.\n\n2. **Real-World Hardware Effect:** Review the updated code in Tab 2.\n\n3. **Current Features:**\n- Uses your listed components.',
        createdAt: Date.now(),
        modelUsed,
        codeWasModified: didUpdateCode,
      };

      updateProjectById(targetProjectId, (p) => ({
        ...p,
        ...(didUpdateCode
          ? {
              code: normalizeArduinoCode(data.updatedCode),
              codeStatus: 'generated' as const,
              codeModel: modelUsed,
            }
          : {}),
        messages: [...p.messages, assistantMessage],
        updatedAt: Date.now(),
      }));
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Could not get a suggestion right now. Please try again.';
      setSuggestionError(message);
    } finally {
      setIsSuggesting(false);
    }
  };

  const handleDeleteMessage = (messageId: string) => {
    updateProjectById(activeProject.id, (p) => ({
      ...p,
      messages: p.messages.filter((m) => m.id !== messageId),
      updatedAt: Date.now(),
    }));
  };

  const handleClearAllMessages = () => {
    setSuggestionError(null);
    updateProjectById(activeProject.id, (p) => ({
      ...p,
      messages: [],
      updatedAt: Date.now(),
    }));
  };

  return (
    <div className="flex min-h-dvh flex-col bg-[#0B0E14] text-[#E6ECF5]">
      <TopBar
        activeTab={appState.activeTab}
        onSelectTab={handleSelectTab}
        onNewProject={handleNewProject}
        onOpenSavedProjects={() => setSavedDrawerOpen(true)}
        savedProjectCount={appState.projects.length}
        hasBlockedCode={activeProject.codeStatus === 'blocked'}
      />

      {updateInfo?.hasUpdate && !dismissedUpdate && (
        <div className="border-b border-sky-500/30 bg-sky-950/70 px-4 py-2.5 text-sm text-sky-100">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2">
            <span>
              <strong>Coders&apos; Studio v{updateInfo.latestVersion}</strong> is now available!
            </span>
            <div className="flex items-center gap-2">
              <a
                href={updateInfo.downloadUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-md bg-sky-500 px-3 py-1 text-xs font-semibold text-slate-950 transition hover:bg-sky-400"
              >
                Download Update
              </a>
              <button
                type="button"
                onClick={() => setDismissedUpdate(true)}
                className="rounded-md px-2 py-1 text-xs text-sky-300 hover:bg-sky-900/60"
              >
                Later
              </button>
            </div>
          </div>
        </div>
      )}

      <main className="flex-1 pb-12">
        {appState.activeTab === 'create' && (
          <CreateTab
            idea={activeProject.idea}
            components={activeProject.components}
            isGenerating={isGenerating}
            errorMessage={createError}
            onIdeaChange={handleIdeaChange}
            onComponentChange={handleComponentChange}
            onAddComponent={handleAddComponent}
            onRemoveComponent={handleRemoveComponent}
            onGenerate={handleGenerateCode}
          />
        )}

        {appState.activeTab === 'code' && (
          <CodeTab
            project={activeProject}
            onGoToCreate={() => handleSelectTab('create')}
            onGoToSuggestions={() => handleSelectTab('suggestions')}
          />
        )}

        {appState.activeTab === 'suggestions' && (
          <SuggestionsTab
            messages={activeProject.messages}
            isLoading={isSuggesting}
            errorMessage={suggestionError}
            onSendPrompt={handleSendSuggestion}
            onDeleteMessage={handleDeleteMessage}
            onClearAllMessages={handleClearAllMessages}
          />
        )}
      </main>

      <SavedProjectsDrawer
        isOpen={savedDrawerOpen}
        projects={appState.projects}
        activeProjectId={activeProject.id}
        onClose={() => setSavedDrawerOpen(false)}
        onSelectProject={handleSelectProject}
        onDeleteProject={handleDeleteProject}
        onNewProject={handleNewProject}
      />
    </div>
  );
}