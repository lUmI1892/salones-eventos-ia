import { useEffect } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { syncBrowserUrl, type HistoryViewSnapshot } from "@/lib/viewUrl";
import { wsClient } from "@/services/websocket";
import { useAppStore } from "@/store/useAppStore";

export function App() {
  const threadId = useAppStore((s) => s.threadId);
  const restoreViewFromHistory = useAppStore((s) => s.restoreViewFromHistory);

  useEffect(() => {
    const state = useAppStore.getState();
    syncBrowserUrl(state.activeView, state.viewPayload, state.viewTitle, "replace");

    const handlePopState = (event: PopStateEvent) => {
      const snapshot = event.state as HistoryViewSnapshot | null;
      if (snapshot?.activeView) {
        restoreViewFromHistory(
          snapshot.activeView,
          snapshot.viewPayload ?? {},
          snapshot.viewTitle ?? null
        );
      } else {
        wsClient.send({ type: "UI_USER_ACTION", action: "BACK_HOME" });
      }
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [restoreViewFromHistory]);

  useEffect(() => {
    wsClient.connect(threadId);
    return () => {
      wsClient.disconnect();
    };
  }, [threadId]);

  return <AppShell />;
}

export default App;
