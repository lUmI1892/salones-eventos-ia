import { AnimatePresence, motion } from "framer-motion";
import { useEffect } from "react";
import { InactivityGuard } from "@/components/controls/InactivityGuard";
import { VoiceHud } from "@/components/controls/VoiceHud";
import { ConversationPanel } from "@/components/layout/ConversationPanel";
import { Stage } from "@/components/layout/Stage";
import { StartScreen } from "@/components/layout/StartScreen";
import { useAppStore } from "@/store/useAppStore";

export function AppShell() {
  const hasStarted = useAppStore((s) => s.hasStarted);
  const chatOpen = useAppStore((s) => s.chatOpen);
  const setChatOpen = useAppStore((s) => s.setChatOpen);

  useEffect(() => {
    if (!chatOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setChatOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [chatOpen, setChatOpen]);

  return (
    <AnimatePresence mode="wait">
      {!hasStarted ? (
        <motion.div
          key="start-screen"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 0.98 }}
          transition={{ duration: 0.25, ease: "easeOut" }}
        >
          <StartScreen />
        </motion.div>
      ) : (
        <motion.div
          key="workspace"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.25, ease: "easeOut" }}
          className="relative flex min-h-screen flex-col bg-background text-foreground"
        >
          <Stage />
          <VoiceHud />
          <InactivityGuard />

          <AnimatePresence>
            {chatOpen && (
              <>
                <motion.div
                  key="chat-backdrop"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  onClick={() => setChatOpen(false)}
                  aria-hidden="true"
                  className="fixed inset-0 z-30 bg-black/55 backdrop-blur-[2px]"
                />
                <motion.div
                  key="chat-drawer"
                  id="conversation-drawer"
                  role="complementary"
                  aria-label="Panel de chat y transcripción"
                  initial={{ x: "100%" }}
                  animate={{ x: 0 }}
                  exit={{ x: "100%" }}
                  transition={{ type: "spring", stiffness: 320, damping: 32 }}
                  className="fixed inset-y-0 right-0 z-40 w-full max-w-[420px] border-l border-border bg-background shadow-2xl"
                >
                  <ConversationPanel />
                </motion.div>
              </>
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
