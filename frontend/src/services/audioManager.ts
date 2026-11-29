import { useAppStore } from "@/store/useAppStore";
import { wsClient } from "@/services/websocket";

function int16BufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToFloat32(b64: string): Float32Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const sampleCount = Math.floor(bytes.byteLength / 2);
  const floats = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    const int16 = view.getInt16(i * 2, true);
    floats[i] = int16 / (int16 < 0 ? 0x8000 : 0x7fff);
  }
  return floats;
}

class AudioManager {
  private captureCtx: AudioContext | null = null;
  private captureNode: AudioWorkletNode | null = null;
  private mediaStream: MediaStream | null = null;

  private playbackCtx: AudioContext | null = null;
  private playerNode: AudioWorkletNode | null = null;

  private targetInputRate = 16000;
  private targetOutputRate = 24000;
  private lastLevelUpdate = 0;
  private lastOutputLevelUpdate = 0;

  setRates(inputRate: number, outputRate: number): void {
    this.targetInputRate = inputRate;
    this.targetOutputRate = outputRate;
    if (this.captureNode) {
      this.captureNode.port.postMessage({
        type: "setRate",
        sampleRate: inputRate,
      });
    }
  }

  private async ensurePlaybackReady(sampleRate: number): Promise<void> {
    if (this.playbackCtx && this.playbackCtx.sampleRate !== sampleRate) {
      await this.playbackCtx.close();
      this.playbackCtx = null;
      this.playerNode = null;
    }

    if (!this.playbackCtx) {
      this.playbackCtx = new AudioContext({ sampleRate });
      await this.playbackCtx.audioWorklet.addModule(
        "/worklets/pcm-player-processor.js"
      );
      this.playerNode = new AudioWorkletNode(
        this.playbackCtx,
        "pcm-player-processor"
      );
      this.playerNode.port.onmessage = (event) => {
        const { rms } = (event.data ?? {}) as { rms?: number };
        if (typeof rms !== "number") return;
        const now = performance.now();
        if (rms === 0 || now - this.lastOutputLevelUpdate > 50) {
          this.lastOutputLevelUpdate = now;
          useAppStore
            .getState()
            .setOutputLevel(rms === 0 ? 0 : Math.min(1, rms * 3.5));
        }
      };
      this.playerNode.connect(this.playbackCtx.destination);
    }

    if (this.playbackCtx.state === "suspended") {
      await this.playbackCtx.resume();
    }
  }

  async startMic(options?: { greet?: boolean }): Promise<void> {
    const store = useAppStore.getState();
    if (store.micState !== "off") return;

    if (!navigator.mediaDevices?.getUserMedia) {
      store.setLastError(
        "El micrófono requiere HTTPS o localhost en este navegador."
      );
      return;
    }

    store.setMicState("starting");
    store.setLastError(null);

    try {

      await this.ensurePlaybackReady(this.targetOutputRate);

      wsClient.send({ type: "VOICE_START", greet: Boolean(options?.greet) });

      this.mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });

      this.captureCtx = new AudioContext();
      await this.captureCtx.audioWorklet.addModule(
        "/worklets/pcm-capture-processor.js"
      );
      if (this.captureCtx.state === "suspended") {
        await this.captureCtx.resume();
      }

      const source = this.captureCtx.createMediaStreamSource(this.mediaStream);
      this.captureNode = new AudioWorkletNode(
        this.captureCtx,
        "pcm-capture-processor",
        {
          processorOptions: {
            targetSampleRate: useAppStore.getState().voiceInputRate || this.targetInputRate,
          },
        }
      );

      this.captureNode.port.onmessage = (event) => {
        const { pcm16, rms } = event.data as {
          pcm16: ArrayBuffer;
          rms: number;
        };
        const now = performance.now();
        if (now - this.lastLevelUpdate > 60) {
          this.lastLevelUpdate = now;
          useAppStore.getState().setMicLevel(Math.min(1, rms * 4));
        }
        wsClient.send({
          type: "AUDIO_CHUNK",
          data: int16BufferToBase64(pcm16),
        });
      };

      source.connect(this.captureNode);
      useAppStore.getState().setMicState("on");
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "No se pudo acceder al micrófono.";
      useAppStore.getState().setLastError(msg);
      await this.stopMic();
    }
  }

  async stopMic(): Promise<void> {
    if (this.captureNode) {
      this.captureNode.disconnect();
      this.captureNode = null;
    }
    if (this.captureCtx) {
      await this.captureCtx.close().catch(() => undefined);
      this.captureCtx = null;
    }
    if (this.mediaStream) {
      for (const track of this.mediaStream.getTracks()) {
        track.stop();
      }
      this.mediaStream = null;
    }
    wsClient.send({ type: "VOICE_STOP" });
    useAppStore.getState().setMicState("off");
    useAppStore.getState().setMicLevel(0);
  }

  async enqueue(b64Pcm16: string, sampleRate = 24000): Promise<void> {
    try {
      await this.ensurePlaybackReady(sampleRate);
      const samples = base64ToFloat32(b64Pcm16);
      if (samples.length > 0 && this.playerNode) {
        this.playerNode.port.postMessage(
          { type: "push", samples },
          [samples.buffer]
        );
      }
    } catch {

    }
  }

  clearPlayback(): void {
    if (this.playerNode) {
      this.playerNode.port.postMessage({ type: "clear" });
    }
    useAppStore.getState().setOutputLevel(0);
  }
}

export const audioManager = new AudioManager();
