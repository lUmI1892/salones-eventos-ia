import { AlertCircle, X } from "lucide-react";
import { VoiceOrb } from "@/components/controls/VoiceOrb";
import { WaveVisualizer } from "@/components/controls/WaveVisualizer";
import { Button } from "@/components/ui/button";
import { audioManager } from "@/services/audioManager";
import { wsClient } from "@/services/websocket";
import { useAppStore } from "@/store/useAppStore";

export function VoiceHud() {
  const micState = useAppStore((s) => s.micState);
  const micLevel = useAppStore((s) => s.micLevel);
  const outputLevel = useAppStore((s) => s.outputLevel);
  const agentStatus = useAppStore((s) => s.agentStatus);
  const connectionState = useAppStore((s) => s.connectionState);
  const chatOpen = useAppStore((s) => s.chatOpen);
  const lastError = useAppStore((s) => s.lastError);
  const setLastError = useAppStore((s) => s.setLastError);

  const isConnected = connectionState === "connected";
  const isMicOn = micState === "on";
  const isStarting = micState === "starting";
  const isSpeaking = agentStatus === "speaking";

  const handleOrbClick = () => {
    if (isSpeaking) {
      audioManager.clearPlayback();
      wsClient.send({ type: "INTERRUPT" });
      return;
    }
    if (micState === "off") {
      void audioManager.startMic();
    } else {
      void audioManager.stopMic();
    }
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-30 flex flex-col items-center gap-1.5 px-4">
      {lastError && !chatOpen && (
        <div
          role="alert"
          className="pointer-events-auto flex max-w-lg items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3.5 py-2 text-xs text-destructive shadow-lg backdrop-blur-md"
        >
          <AlertCircle className="size-3.5 shrink-0" />
          <span className="line-clamp-1">{lastError}</span>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={() => setLastError(null)}
            aria-label="Cerrar aviso"
          >
            <X className="size-3.5" />
          </Button>
        </div>
      )}

      <div className="pointer-events-auto flex flex-col items-center gap-1.5">
        <VoiceOrb
          size="md"
          onClick={handleOrbClick}
          disabled={!isConnected || isStarting}
          ariaLabel={
            isSpeaking
              ? "Interrumpir asistente"
              : isMicOn
                ? "Pausar micrófono"
                : "Activar micrófono"
          }
        />

        <div className="rounded-full border border-border/60 bg-background/80 px-2.5 py-0.5 shadow-sm backdrop-blur-md">
          <WaveVisualizer
            micState={micState}
            micLevel={isSpeaking ? Math.max(outputLevel, 0.35) : micLevel}
            agentStatus={agentStatus}
          />
        </div>
      </div>
    </div>
  );
}
