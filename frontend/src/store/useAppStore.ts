import { create } from "zustand";
import { syncBrowserUrl } from "@/lib/viewUrl";
import type { AgentStatus, ViewName, ViewPayloads } from "@/types/events";

export type ConnectionState = "disconnected" | "connecting" | "connected";
export type MicState = "off" | "starting" | "on";
export type ThemeMode = "dark" | "light";

const THEME_STORAGE_KEY = "salones_ai_theme";

function applyDomTheme(theme: ThemeMode): void {
  if (typeof document !== "undefined") {
    document.documentElement.classList.toggle("dark", theme === "dark");
    document.documentElement.style.colorScheme = theme;
  }
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {

  }
}

function getInitialTheme(): ThemeMode {
  let initial: ThemeMode = "dark";
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === "light" || stored === "dark") {
      initial = stored;
    }
  } catch {

  }
  applyDomTheme(initial);
  return initial;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  source: "text" | "voice";
  final: boolean;
}

const THREAD_STORAGE_KEY = "salones_ai_thread_id";

function getOrCreateThreadId(): string {
  try {
    const existing = localStorage.getItem(THREAD_STORAGE_KEY);
    if (existing) return existing;
    const created =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `thread-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    localStorage.setItem(THREAD_STORAGE_KEY, created);
    return created;
  } catch {
    return `thread-${Date.now()}`;
  }
}

interface AppState {
  threadId: string;
  connectionState: ConnectionState;
  activeView: ViewName;
  viewTitle: string | null;
  viewPayload: ViewPayloads[ViewName] | Record<string, unknown>;
  messages: ChatMessage[];
  agentStatus: AgentStatus;
  micState: MicState;
  micLevel: number;
  outputLevel: number;
  hasStarted: boolean;
  chatOpen: boolean;
  voiceInputRate: number;
  voiceOutputRate: number;
  voiceProvider: string | null;
  lastError: string | null;
  theme: ThemeMode;

  setConnectionState: (state: ConnectionState) => void;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  setView: (
    view: ViewName,
    payload: ViewPayloads[ViewName] | Record<string, unknown>,
    title?: string | null
  ) => void;
  restoreViewFromHistory: (
    view: ViewName,
    payload: ViewPayloads[ViewName] | Record<string, unknown>,
    title?: string | null
  ) => void;
  addUserMessage: (text: string, source?: "text" | "voice") => void;
  applyTextDelta: (delta: {
    message_id: string;
    role: "user" | "assistant";
    text: string;
    source: "text" | "voice";
    final: boolean;
  }) => void;
  setAgentStatus: (status: AgentStatus) => void;
  setMicState: (state: MicState) => void;
  setMicLevel: (level: number) => void;
  setOutputLevel: (level: number) => void;
  setHasStarted: (started: boolean) => void;
  setChatOpen: (open: boolean) => void;
  toggleChat: () => void;
  setVoiceReady: (provider: string, inputRate: number, outputRate: number) => void;
  setLastError: (message: string | null) => void;
  resetSession: () => string;
}

export const useAppStore = create<AppState>((set) => ({
  threadId: getOrCreateThreadId(),
  connectionState: "disconnected",
  activeView: "HOME_RACK",
  viewTitle: "Nuestros Salones de Eventos",
  viewPayload: { venues: [] },
  messages: [],
  agentStatus: "idle",
  micState: "off",
  micLevel: 0,
  outputLevel: 0,
  hasStarted: false,
  chatOpen: false,
  voiceInputRate: 16000,
  voiceOutputRate: 24000,
  voiceProvider: null,
  lastError: null,
  theme: getInitialTheme(),

  setConnectionState: (connectionState) => set({ connectionState }),

  setTheme: (theme) => {
    applyDomTheme(theme);
    set({ theme });
  },

  toggleTheme: () =>
    set((state) => {
      const next: ThemeMode = state.theme === "dark" ? "light" : "dark";
      applyDomTheme(next);
      return { theme: next };
    }),

  setView: (activeView, viewPayload, viewTitle = null) => {
    syncBrowserUrl(activeView, viewPayload, viewTitle ?? null, "push");
    set({
      activeView,
      viewPayload,
      viewTitle: viewTitle ?? null,
    });
  },

  restoreViewFromHistory: (activeView, viewPayload, viewTitle = null) => {
    if (typeof document !== "undefined") {
      document.title = viewTitle
        ? `${viewTitle} • Elianne`
        : "Elianne • Concierge de Eventos";
    }
    set({
      activeView,
      viewPayload,
      viewTitle: viewTitle ?? null,
    });
  },

  addUserMessage: (text, source = "text") =>
    set((state) => ({
      messages: [
        ...state.messages,
        {
          id:
            typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
              ? crypto.randomUUID()
              : `usr-${Date.now()}`,
          role: "user",
          text,
          source,
          final: true,
        },
      ],
    })),

  applyTextDelta: ({ message_id, role, text, source, final }) =>
    set((state) => {
      const idx = state.messages.findIndex((m) => m.id === message_id);
      if (idx === -1) {
        if (!text && final) return state;
        return {
          messages: [
            ...state.messages,
            { id: message_id, role, text, source, final },
          ],
        };
      }
      const next = [...state.messages];
      const existing = next[idx];
      next[idx] = {
        ...existing,
        text: existing.text + text,
        final: final || existing.final,
      };
      return { messages: next };
    }),

  setAgentStatus: (agentStatus) => set({ agentStatus }),
  setMicState: (micState) => set({ micState }),
  setMicLevel: (micLevel) => set({ micLevel }),
  setOutputLevel: (outputLevel) => set({ outputLevel }),
  setHasStarted: (hasStarted) => set({ hasStarted }),
  setChatOpen: (chatOpen) => set({ chatOpen }),
  toggleChat: () => set((state) => ({ chatOpen: !state.chatOpen })),
  setVoiceReady: (voiceProvider, voiceInputRate, voiceOutputRate) =>
    set({ voiceProvider, voiceInputRate, voiceOutputRate }),
  setLastError: (lastError) => set({ lastError }),

  resetSession: () => {
    const newId =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `thread-${Date.now()}`;
    try {
      localStorage.setItem(THREAD_STORAGE_KEY, newId);
    } catch {

    }
    syncBrowserUrl("HOME_RACK", { venues: [] }, "Nuestros Salones de Eventos", "replace");
    set({
      threadId: newId,
      messages: [],
      lastError: null,
      agentStatus: "idle",
      outputLevel: 0,
      activeView: "HOME_RACK",
      viewTitle: "Nuestros Salones de Eventos",
      viewPayload: { venues: [] },
    });
    return newId;
  },
}));
