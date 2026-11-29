import type { MicState } from "@/store/useAppStore";
import type { AgentStatus } from "@/types/events";

interface WaveVisualizerProps {
  micState: MicState;
  micLevel: number;
  agentStatus: AgentStatus;
}

const BASE_WEIGHTS = [0.35, 0.65, 0.9, 1.0, 0.8, 0.55, 0.4];

export function WaveVisualizer({
  micState,
  micLevel,
  agentStatus,
}: WaveVisualizerProps) {
  const isListening = micState === "on";
  const isSpeaking = agentStatus === "speaking";
  const active = isListening || isSpeaking;

  return (
    <div
      className="flex h-7 items-center gap-1 px-2"
      aria-hidden="true"
    >
      {BASE_WEIGHTS.map((weight, idx) => {
        let heightPct = 22;
        if (isListening) {
          heightPct = Math.min(100, Math.max(24, Math.round((0.2 + micLevel * 0.85) * weight * 100)));
        } else if (isSpeaking) {
          heightPct = Math.round((0.45 + 0.5 * weight) * 100);
        }

        return (
          <span
            key={idx}
            style={{ height: `${heightPct}%` }}
            className={`w-1 rounded-full transition-all duration-100 ${
              isListening
                ? "bg-sky-400"
                : isSpeaking
                  ? "bg-amber-400 animate-pulse"
                  : active
                    ? "bg-amber-400"
                    : "bg-muted-foreground/40"
            }`}
          />
        );
      })}
    </div>
  );
}
