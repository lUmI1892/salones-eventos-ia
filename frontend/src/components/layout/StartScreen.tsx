import { motion } from "framer-motion";
import { Mic } from "lucide-react";
import { ThemeToggle } from "@/components/controls/ThemeToggle";
import { VoiceOrb } from "@/components/controls/VoiceOrb";
import { SalonFuturisticBackdrop } from "@/components/layout/SalonFuturisticBackdrop";
import { Button } from "@/components/ui/button";
import { audioManager } from "@/services/audioManager";
import { useAppStore } from "@/store/useAppStore";

export function StartScreen() {
  const connectionState = useAppStore((s) => s.connectionState);
  const setHasStarted = useAppStore((s) => s.setHasStarted);
  const setChatOpen = useAppStore((s) => s.setChatOpen);

  const isConnected = connectionState === "connected";

  const handleStartVoice = () => {
    setHasStarted(true);
    setChatOpen(false);
    void audioManager.startMic({ greet: true });
  };

  const connColor =
    connectionState === "connected"
      ? "bg-emerald-500"
      : connectionState === "connecting"
        ? "bg-amber-500 animate-pulse"
        : "bg-destructive";

  const connText =
    connectionState === "connected"
      ? "Sistema en línea"
      : connectionState === "connecting"
        ? "Conectando con el asistente..."
        : "Desconectado — reintentando";

  return (
    <div className="relative flex min-h-screen w-full flex-col items-center justify-center overflow-hidden bg-background px-6 py-12 text-foreground">
      <div className="fixed top-4 right-6 z-30">
        <ThemeToggle />
      </div>
      <SalonFuturisticBackdrop />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,var(--background)_0%,transparent_65%)] opacity-75"
      />
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: "easeOut" }}
        className="relative z-10 flex max-w-xl flex-col items-center text-center"
      >
        <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-5xl">
          Conversa y recorre nuestros salones en vivo
        </h1>

        <p className="mt-4 max-w-md text-sm leading-relaxed text-muted-foreground sm:text-base">
          Cotiza, revisa fechas y explora galerías hablando con naturalidad.
          Todo lo que pidas aparecerá al instante en pantalla.
        </p>

        <div className="my-10">
          <VoiceOrb
            size="lg"
            onClick={handleStartVoice}
            disabled={!isConnected}
            ariaLabel="Iniciar conversación por voz"
          />
        </div>

        <motion.div
          animate={
            isConnected
              ? { y: [0, -9, 0], scale: [1, 1.03, 1] }
              : { y: 0, scale: 1 }
          }
          transition={{
            repeat: Infinity,
            duration: 1.8,
            ease: "easeInOut",
          }}
          className="relative inline-flex items-center justify-center"
        >
          {isConnected && (
            <motion.span
              aria-hidden="true"
              animate={{ scale: [1, 1.18, 1], opacity: [0.45, 0, 0.45] }}
              transition={{
                repeat: Infinity,
                duration: 1.8,
                ease: "easeOut",
              }}
              className="pointer-events-none absolute -inset-1.5 rounded-full border border-primary/50"
            />
          )}

          <Button
            type="button"
            size="lg"
            onClick={handleStartVoice}
            disabled={!isConnected}
            className="relative h-12 rounded-full px-10 text-base font-semibold shadow-xl"
          >
            <Mic className="size-4" />
            Iniciar
          </Button>
        </motion.div>

        <div className="mt-8 flex items-center gap-2 text-xs text-muted-foreground">
          <span className={`size-2 rounded-full ${connColor}`} />
          <span>{connText}</span>
        </div>
      </motion.div>
    </div>
  );
}
