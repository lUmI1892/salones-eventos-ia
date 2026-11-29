import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, LayoutGrid, MapPin, MessageSquare } from "lucide-react";
import { ThemeToggle } from "@/components/controls/ThemeToggle";
import { SalonFuturisticBackdrop } from "@/components/layout/SalonFuturisticBackdrop";
import { Button } from "@/components/ui/button";
import { VIEW_COMPONENTS, VIEW_FALLBACK_TITLES } from "@/components/views";
import { wsClient } from "@/services/websocket";
import { useAppStore } from "@/store/useAppStore";

export function Stage() {
  const activeView = useAppStore((s) => s.activeView);
  const viewTitle = useAppStore((s) => s.viewTitle);
  const viewPayload = useAppStore((s) => s.viewPayload);
  const chatOpen = useAppStore((s) => s.chatOpen);
  const toggleChat = useAppStore((s) => s.toggleChat);
  const messages = useAppStore((s) => s.messages);

  const ActiveComponent = VIEW_COMPONENTS[activeView];
  const displayTitle = viewTitle || VIEW_FALLBACK_TITLES[activeView];

  const handleBackHome = () => {
    wsClient.send({ type: "UI_USER_ACTION", action: "BACK_HOME" });
  };

  const handleOpenAllLocations = () => {
    wsClient.send({ type: "UI_USER_ACTION", action: "OPEN_MAP" });
  };

  return (
    <main className="relative flex min-h-screen flex-1 flex-col overflow-x-clip bg-background">
      <SalonFuturisticBackdrop />

      <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-border bg-background/85 px-6 py-3.5 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <div className="flex size-8 items-center justify-center rounded-lg border border-border bg-muted text-foreground">
            <LayoutGrid className="size-4" />
          </div>
          <div>
            <p className="text-[11px] font-medium text-muted-foreground">
              Elianne • Concierge de Eventos
            </p>
            <h2 className="text-base font-semibold tracking-tight text-foreground sm:text-lg">
              {displayTitle}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {activeView !== "HOME_RACK" && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleBackHome}
            >
              <ArrowLeft className="size-3.5" />
              Inicio
            </Button>
          )}

          <Button
            type="button"
            variant={activeView === "LOCATION_MAP" ? "default" : "outline"}
            size="sm"
            onClick={handleOpenAllLocations}
            title="Ver ubicaciones de todos los salones en el mapa"
          >
            <MapPin className="size-3.5" />
            Ubicaciones
          </Button>

          <Button
            type="button"
            variant={chatOpen ? "default" : "outline"}
            size="sm"
            onClick={toggleChat}
            aria-expanded={chatOpen}
            aria-controls="conversation-drawer"
          >
            <MessageSquare className="size-3.5" />
            {chatOpen ? "Ocultar chat" : "Transcripción"}
            {!chatOpen && messages.length > 0 && (
              <span className="ml-1 size-1.5 rounded-full bg-current" />
            )}
          </Button>

          <ThemeToggle />
        </div>
      </header>

      <div className="relative z-10 flex flex-1 flex-col overflow-y-auto px-6 pt-6 pb-28 lg:px-10">
        <AnimatePresence mode="wait">
          <motion.div
            key={`${activeView}-${displayTitle}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="mx-auto my-auto w-full max-w-[1400px]"
          >
            <ActiveComponent payload={viewPayload as never} />
          </motion.div>
        </AnimatePresence>
      </div>
    </main>
  );
}
