import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, Clock } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { audioManager } from "@/services/audioManager";
import { useAppStore } from "@/store/useAppStore";

const INACTIVITY_TIMEOUT_MS = 60_000;
const WARNING_COUNTDOWN_SECONDS = 10;

export function InactivityGuard() {
  const hasStarted = useAppStore((s) => s.hasStarted);
  const agentStatus = useAppStore((s) => s.agentStatus);
  const micLevel = useAppStore((s) => s.micLevel);
  const outputLevel = useAppStore((s) => s.outputLevel);
  const messageCount = useAppStore((s) => s.messages.length);
  const resetSession = useAppStore((s) => s.resetSession);
  const setChatOpen = useAppStore((s) => s.setChatOpen);
  const setHasStarted = useAppStore((s) => s.setHasStarted);

  const lastActivityRef = useRef<number>(Date.now());
  const [countdown, setCountdown] = useState<number | null>(null);

  const markActivity = useCallback(() => {
    lastActivityRef.current = Date.now();
  }, []);

  const handleContinue = useCallback(() => {
    lastActivityRef.current = Date.now();
    setCountdown(null);
  }, []);

  const handleEndSession = useCallback(() => {
    setCountdown(null);
    void audioManager.stopMic();
    resetSession();
    setChatOpen(false);
    setHasStarted(false);
  }, [resetSession, setChatOpen, setHasStarted]);

  useEffect(() => {
    if (!hasStarted) {
      setCountdown(null);
      return;
    }
    lastActivityRef.current = Date.now();
  }, [hasStarted]);

  useEffect(() => {
    if (!hasStarted || countdown !== null) return;
    if (
      micLevel > 0.04 ||
      outputLevel > 0.02 ||
      (agentStatus !== "idle" && agentStatus !== "listening")
    ) {
      lastActivityRef.current = Date.now();
    }
  }, [hasStarted, countdown, micLevel, outputLevel, agentStatus]);

  useEffect(() => {
    if (!hasStarted || countdown !== null) return;
    lastActivityRef.current = Date.now();
  }, [hasStarted, countdown, messageCount]);

  useEffect(() => {
    if (!hasStarted || countdown !== null) return;

    const events: Array<keyof WindowEventMap> = [
      "pointerdown",
      "keydown",
      "touchstart",
      "wheel",
    ];

    for (const ev of events) {
      window.addEventListener(ev, markActivity, { passive: true });
    }

    const intervalId = window.setInterval(() => {
      if (Date.now() - lastActivityRef.current >= INACTIVITY_TIMEOUT_MS) {
        setCountdown(WARNING_COUNTDOWN_SECONDS);
      }
    }, 500);

    return () => {
      for (const ev of events) {
        window.removeEventListener(ev, markActivity);
      }
      window.clearInterval(intervalId);
    };
  }, [hasStarted, countdown, markActivity]);

  useEffect(() => {
    if (countdown === null) return;

    if (countdown <= 0) {
      handleEndSession();
      return;
    }

    const timerId = window.setTimeout(() => {
      setCountdown((prev) => (prev === null ? null : prev - 1));
    }, 1000);

    return () => window.clearTimeout(timerId);
  }, [countdown, handleEndSession]);

  const progressPct =
    countdown === null ? 100 : Math.max(0, (countdown / WARNING_COUNTDOWN_SECONDS) * 100);

  return (
    <AnimatePresence>
      {countdown !== null && (
        <motion.div
          key="inactivity-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
        >
          <motion.div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="inactivity-title"
            aria-describedby="inactivity-desc"
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 6 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="w-full max-w-md overflow-hidden rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-2xl"
          >
            <div className="flex items-start gap-3.5">
              <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-500">
                <AlertTriangle className="size-5" />
              </div>

              <div className="min-w-0 flex-1">
                <h2
                  id="inactivity-title"
                  className="text-base font-semibold tracking-tight text-foreground"
                >
                  Sesión por finalizar por inactividad
                </h2>
                <p
                  id="inactivity-desc"
                  className="mt-1.5 text-sm leading-relaxed text-muted-foreground"
                >
                  No detectamos actividad en el último minuto. La sesión terminará en{" "}
                  <span className="font-semibold tabular-nums text-foreground">
                    {countdown} {countdown === 1 ? "segundo" : "segundos"}
                  </span>{" "}
                  a menos que continúes.
                </p>
              </div>
            </div>

            <div className="mt-5 space-y-2">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="size-3.5" />
                  Tiempo restante
                </span>
                <span className="font-semibold tabular-nums text-foreground">
                  {countdown}s
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-amber-500 transition-[width] duration-700 ease-linear"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="outline"
                onClick={handleEndSession}
              >
                Finalizar sesión
              </Button>
              <Button
                type="button"
                autoFocus
                onClick={handleContinue}
              >
                Continuar
              </Button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
