import { Loader2, Mic, Radio, Search, Sparkles } from "lucide-react";
import type { ConnectionState } from "@/store/useAppStore";
import type { AgentStatus } from "@/types/events";

interface StatusIndicatorProps {
  agentStatus: AgentStatus;
  connectionState: ConnectionState;
}

const STATUS_META: Record<
  AgentStatus,
  { label: string; colorClass: string; Icon: typeof Sparkles }
> = {
  idle: {
    label: "Listo para ayudarte",
    colorClass: "text-emerald-400",
    Icon: Sparkles,
  },
  thinking: {
    label: "Pensando...",
    colorClass: "text-amber-400",
    Icon: Loader2,
  },
  searching: {
    label: "Consultando sistema...",
    colorClass: "text-amber-300",
    Icon: Search,
  },
  listening: {
    label: "Escuchando tu voz...",
    colorClass: "text-sky-400",
    Icon: Mic,
  },
  speaking: {
    label: "Respondiendo por voz...",
    colorClass: "text-amber-400",
    Icon: Radio,
  },
};

export function StatusIndicator({
  agentStatus,
  connectionState,
}: StatusIndicatorProps) {
  const { label, colorClass, Icon } = STATUS_META[agentStatus] ?? STATUS_META.idle;
  const spin = agentStatus === "thinking";

  const connColor =
    connectionState === "connected"
      ? "bg-emerald-500"
      : connectionState === "connecting"
        ? "bg-amber-400 animate-pulse"
        : "bg-rose-500";

  const connLabel =
    connectionState === "connected"
      ? "En línea"
      : connectionState === "connecting"
        ? "Conectando..."
        : "Desconectado";

  return (
    <div className="flex items-center justify-between gap-3 text-xs">
      <div className={`flex items-center gap-1.5 font-medium ${colorClass}`}>
        <Icon className={`size-3.5 ${spin ? "animate-spin" : ""}`} />
        <span>{label}</span>
      </div>
      <div
        className="flex items-center gap-1.5 text-muted-foreground"
        title={`Estado WebSocket: ${connLabel}`}
      >
        <span className={`size-2 rounded-full ${connColor}`} />
        <span>{connLabel}</span>
      </div>
    </div>
  );
}
