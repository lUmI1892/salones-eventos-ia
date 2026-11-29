import { Loader2, Mic, MicOff, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { audioManager } from "@/services/audioManager";
import { wsClient } from "@/services/websocket";
import { useAppStore } from "@/store/useAppStore";

export function MicButton() {
  const micState = useAppStore((s) => s.micState);
  const agentStatus = useAppStore((s) => s.agentStatus);
  const connectionState = useAppStore((s) => s.connectionState);

  const handleToggle = () => {
    if (micState === "off") {
      void audioManager.startMic();
    } else {
      void audioManager.stopMic();
    }
  };

  const handleInterrupt = () => {
    audioManager.clearPlayback();
    wsClient.send({ type: "INTERRUPT" });
  };

  const isOn = micState === "on";
  const isStarting = micState === "starting";

  return (
    <div className="flex items-center gap-1.5">
      <Button
        type="button"
        onClick={handleToggle}
        disabled={connectionState !== "connected" || isStarting}
        variant={isOn ? "destructive" : "outline"}
        size="icon"
        aria-label={isOn ? "Detener micrófono" : "Activar conversación por voz"}
        title={isOn ? "Detener micrófono" : "Hablar con el asistente"}
        className={
          isOn
            ? "relative"
            : undefined
        }
      >
        {isStarting ? (
          <Loader2 className="size-4 animate-spin" />
        ) : isOn ? (
          <Mic className="size-4 animate-pulse" />
        ) : (
          <MicOff className="size-4" />
        )}
      </Button>

      {agentStatus === "speaking" && (
        <Button
          type="button"
          onClick={handleInterrupt}
          variant="outline"
          size="icon"
          aria-label="Interrumpir audio del asistente"
          title="Interrumpir respuesta"
          className="border-amber-500/50 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25"
        >
          <Square className="size-3.5 fill-current" />
        </Button>
      )}
    </div>
  );
}
