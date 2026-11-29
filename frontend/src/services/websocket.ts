import { useAppStore } from "@/store/useAppStore";
import type { ClientToServerEvent, ServerToClientEvent } from "@/types/events";
import { audioManager } from "@/services/audioManager";

const DEFAULT_WS_BASE = "ws://localhost:8000/ws/session";

class WebSocketClient {
  private ws: WebSocket | null = null;
  private threadId: string | null = null;
  private reconnectTimer: number | null = null;
  private reconnectAttempts = 0;
  private manualClose = false;

  private buildUrl(threadId: string): string {
    const base = (import.meta.env.VITE_WS_URL || DEFAULT_WS_BASE).replace(/\/$/, "");
    return `${base}/${encodeURIComponent(threadId)}`;
  }

  connect(threadId: string): void {
    if (
      this.ws &&
      this.threadId === threadId &&
      (this.ws.readyState === WebSocket.OPEN ||
        this.ws.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    this.disconnect();
    this.manualClose = false;
    this.threadId = threadId;

    const store = useAppStore.getState();
    store.setConnectionState("connecting");

    const socket = new WebSocket(this.buildUrl(threadId));
    this.ws = socket;

    socket.onopen = () => {
      if (this.ws !== socket) return;
      this.reconnectAttempts = 0;
      useAppStore.getState().setConnectionState("connected");
      useAppStore.getState().setLastError(null);
    };

    socket.onmessage = (event) => {
      if (this.ws !== socket) return;
      try {
        const data = JSON.parse(event.data) as ServerToClientEvent;
        this.dispatch(data);
      } catch {
        useAppStore.getState().setLastError("Respuesta inválida del servidor WebSocket.");
      }
    };

    socket.onerror = () => {
      if (this.ws !== socket) return;
      useAppStore.getState().setConnectionState("disconnected");
    };

    socket.onclose = () => {
      if (this.ws !== socket) return;
      this.ws = null;
      useAppStore.getState().setConnectionState("disconnected");
      if (!this.manualClose && this.threadId) {
        this.scheduleReconnect(this.threadId);
      }
    };
  }

  private scheduleReconnect(threadId: string): void {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
    }
    const delayMs = Math.min(10000, 1000 * Math.pow(1.6, this.reconnectAttempts));
    this.reconnectAttempts += 1;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.manualClose) {
        this.connect(threadId);
      }
    }, delayMs);
  }

  disconnect(): void {
    this.manualClose = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      const old = this.ws;
      this.ws = null;
      old.close();
    }
    useAppStore.getState().setConnectionState("disconnected");
  }

  send(event: ClientToServerEvent): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      useAppStore
        .getState()
        .setLastError("Sin conexión con el servidor. Reintentando...");
      return false;
    }
    this.ws.send(JSON.stringify(event));
    return true;
  }

  private dispatch(event: ServerToClientEvent): void {
    const store = useAppStore.getState();

    switch (event.type) {
      case "UI_UPDATE":
        store.setView(event.view, event.payload, event.title ?? null);
        break;
      case "TEXT_DELTA":
        store.applyTextDelta(event);
        break;
      case "AUDIO_RESPONSE":
        void audioManager.enqueue(event.data, event.sample_rate);
        break;
      case "INTERRUPTED":
        audioManager.clearPlayback();
        break;
      case "AGENT_STATUS":
        store.setAgentStatus(event.status);
        break;
      case "VOICE_READY":
        store.setVoiceReady(
          event.provider,
          event.input_sample_rate,
          event.output_sample_rate
        );
        audioManager.setRates(event.input_sample_rate, event.output_sample_rate);
        break;
      case "ERROR":
        store.setLastError(event.message);
        if (store.micState === "starting") {
          void audioManager.stopMic();
        }
        break;
    }
  }
}

export const wsClient = new WebSocketClient();
