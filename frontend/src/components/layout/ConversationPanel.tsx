import { AlertCircle, Mic, RotateCcw, Sparkles, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { MicButton } from "@/components/controls/MicButton";
import { StatusIndicator } from "@/components/controls/StatusIndicator";
import { TextInput } from "@/components/controls/TextInput";
import { WaveVisualizer } from "@/components/controls/WaveVisualizer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { audioManager } from "@/services/audioManager";
import { wsClient } from "@/services/websocket";
import { useAppStore } from "@/store/useAppStore";

export function ConversationPanel() {
  const messages = useAppStore((s) => s.messages);
  const agentStatus = useAppStore((s) => s.agentStatus);
  const connectionState = useAppStore((s) => s.connectionState);
  const micState = useAppStore((s) => s.micState);
  const micLevel = useAppStore((s) => s.micLevel);
  const lastError = useAppStore((s) => s.lastError);
  const setLastError = useAppStore((s) => s.setLastError);
  const resetSession = useAppStore((s) => s.resetSession);
  const setChatOpen = useAppStore((s) => s.setChatOpen);

  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleNewSession = async () => {
    if (micState !== "off") {
      await audioManager.stopMic();
    }
    audioManager.clearPlayback();
    const newId = resetSession();
    wsClient.connect(newId);
  };

  return (
    <aside className="flex h-full flex-col bg-background">
      <header className="space-y-2.5 border-b border-border px-4 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex size-8 items-center justify-center rounded-lg bg-muted text-foreground">
              <Sparkles className="size-4" />
            </div>
            <div>
              <h1 className="text-sm font-semibold tracking-tight text-foreground">
                Concierge de Eventos
              </h1>
              <p className="text-[11px] text-muted-foreground">
                Asistente multimodal por voz y texto
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => void handleNewSession()}
              aria-label="Nueva conversación"
              title="Iniciar nueva conversación"
            >
              <RotateCcw className="size-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => setChatOpen(false)}
              aria-label="Ocultar chat"
              title="Ocultar chat"
            >
              <X className="size-4" />
            </Button>
          </div>
        </div>

        <StatusIndicator
          agentStatus={agentStatus}
          connectionState={connectionState}
        />
      </header>

      {lastError && (
        <div
          role="alert"
          className="mx-3 mt-3 flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <p className="flex-1 leading-relaxed">{lastError}</p>
          <button
            type="button"
            onClick={() => setLastError(null)}
            aria-label="Descartar aviso de error"
            className="rounded p-0.5 hover:bg-destructive/15"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}

      <ScrollArea className="flex-1 px-4 py-4">
        {messages.length === 0 ? (
          <div className="py-4">
            <div className="rounded-xl border border-border bg-muted/50 p-3.5 text-xs leading-relaxed text-muted-foreground">
              La transcripción de tu conversación por voz o texto aparecerá aquí.
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {messages.map((msg) => {
              const isUser = msg.role === "user";
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
                      isUser
                        ? "bg-primary text-primary-foreground font-medium"
                        : "border border-border bg-card text-card-foreground"
                    }`}
                  >
                    {msg.text}
                    {!msg.final && (
                      <span className="ml-1 inline-block h-3 w-1.5 animate-pulse bg-current align-middle opacity-70" />
                    )}
                  </div>
                  {msg.source === "voice" && (
                    <Badge
                      variant="outline"
                      className="mt-1 text-[10px] text-muted-foreground"
                    >
                      <Mic className="mr-1 size-2.5" />
                      Voz
                    </Badge>
                  )}
                </div>
              );
            })}
            <div ref={bottomRef} />
          </div>
        )}
      </ScrollArea>

      <footer className="border-t border-border bg-background p-3">
        <div className="flex items-center gap-2">
          <MicButton />
          <WaveVisualizer
            micState={micState}
            micLevel={micLevel}
            agentStatus={agentStatus}
          />
          <TextInput />
        </div>
      </footer>
    </aside>
  );
}
