import { motion } from "framer-motion";
import { Landmark, Loader2, Mic, MicOff, Radio } from "lucide-react";
import { useAppStore } from "@/store/useAppStore";

interface VoiceOrbProps {
  size?: "lg" | "md";
  onClick?: () => void;
  disabled?: boolean;
  ariaLabel?: string;
}

export function VoiceOrb({
  size = "md",
  onClick,
  disabled = false,
  ariaLabel,
}: VoiceOrbProps) {
  const micState = useAppStore((s) => s.micState);
  const micLevel = useAppStore((s) => s.micLevel);
  const outputLevel = useAppStore((s) => s.outputLevel);
  const agentStatus = useAppStore((s) => s.agentStatus);
  const hasStarted = useAppStore((s) => s.hasStarted);

  const isProcessing =
    agentStatus === "thinking" ||
    agentStatus === "searching" ||
    micState === "starting";
  const isSpeaking = agentStatus === "speaking" || outputLevel > 0.02;
  const isListening =
    !isSpeaking &&
    !isProcessing &&
    (micState === "on" || agentStatus === "listening");

  const amplitude = isSpeaking
    ? Math.max(outputLevel, agentStatus === "speaking" ? 0.22 : 0)
    : isListening
      ? micLevel
      : 0;

  const isLarge = size === "lg";
  const boxSize = isLarge ? "size-52" : "size-13";
  const haloSize = isLarge ? "size-36" : "size-10";
  const secondaryHaloSize = isLarge ? "size-42" : "size-11";
  const coreSize = isLarge ? "size-32" : "size-9";
  const iconSize = isLarge ? "size-10" : "size-4";

  const palette = isSpeaking
    ? {
        halo: "conic-gradient(from 0deg, rgba(245,158,11,0.9), rgba(236,72,153,0.75), rgba(56,189,248,0.85), rgba(245,158,11,0.9))",
        secondaryHalo:
          "conic-gradient(from 180deg, rgba(56,189,248,0.55), transparent 45%, rgba(245,158,11,0.55), transparent 95%)",
        core: "radial-gradient(circle at 50% 50%, #fde68a 0%, #f59e0b 52%, #7c3aed 100%)",
        ringColor: "border-amber-400/45",
        glow: "shadow-[0_0_50px_rgba(245,158,11,0.45)]",
      }
    : isListening
      ? {
          halo: "conic-gradient(from 0deg, rgba(56,189,248,0.95), rgba(99,102,241,0.85), rgba(34,211,238,0.9), rgba(56,189,248,0.95))",
          secondaryHalo:
            "conic-gradient(from 180deg, rgba(34,211,238,0.6), transparent 45%, rgba(99,102,241,0.6), transparent 95%)",
          core: "radial-gradient(circle at 50% 50%, #bae6fd 0%, #0ea5e9 52%, #4338ca 100%)",
          ringColor: "border-sky-400/45",
          glow: "shadow-[0_0_48px_rgba(56,189,248,0.45)]",
        }
      : isProcessing
        ? {
            halo: "conic-gradient(from 0deg, rgba(251,191,36,0.95), rgba(56,189,248,0.9), rgba(168,85,247,0.85), rgba(251,191,36,0.95))",
            secondaryHalo:
              "conic-gradient(from 180deg, rgba(168,85,247,0.6), transparent 45%, rgba(251,191,36,0.6), transparent 95%)",
            core: "radial-gradient(circle at 50% 50%, #e0e7ff 0%, #6366f1 56%, #1e1b4b 100%)",
            ringColor: "border-indigo-400/45",
            glow: "shadow-[0_0_40px_rgba(99,102,241,0.4)]",
          }
        : {
            halo: "conic-gradient(from 0deg, rgba(245,158,11,0.55), rgba(56,189,248,0.55), rgba(139,92,246,0.5), rgba(245,158,11,0.55))",
            secondaryHalo:
              "conic-gradient(from 180deg, rgba(56,189,248,0.35), transparent 45%, rgba(245,158,11,0.35), transparent 95%)",
            core: "radial-gradient(circle at 50% 50%, #3f3f46 0%, #18181b 65%, #09090b 100%)",
            ringColor: "border-zinc-500/40",
            glow: "shadow-[0_0_36px_rgba(56,189,248,0.18)]",
          };

  const Icon = isProcessing
    ? Loader2
    : isSpeaking
      ? Radio
      : isListening
        ? Mic
        : hasStarted
          ? MicOff
          : Landmark;

  const content = (
    <div
      className={`relative flex items-center justify-center rounded-full select-none ${boxSize}`}
    >

      <motion.div
        animate={{
          scale:
            isSpeaking || isListening
              ? 1 + amplitude * (isLarge ? 0.42 : 0.5)
              : [0.96, 1.08, 0.96],
          opacity:
            isSpeaking || isListening
              ? 0.55 + amplitude * 0.4
              : [0.24, 0.42, 0.24],
        }}
        transition={
          isSpeaking || isListening
            ? { type: "spring", stiffness: 220, damping: 20 }
            : { repeat: Infinity, duration: 2.8, ease: "easeInOut" }
        }
        className={`pointer-events-none absolute inset-1 rounded-full blur-xl ${
          isSpeaking
            ? "bg-amber-500/35"
            : isListening
              ? "bg-sky-500/35"
              : isProcessing
                ? "bg-indigo-500/35"
                : "bg-sky-500/20"
        }`}
      />

      <motion.div
        animate={{
          scale:
            isSpeaking || isListening
              ? 1 + amplitude * 0.36
              : [0.96, 1.12, 0.96],
          opacity:
            isSpeaking || isListening
              ? 0.4 + amplitude * 0.5
              : [0.2, 0.5, 0.2],
        }}
        transition={
          isSpeaking || isListening
            ? { type: "spring", stiffness: 260, damping: 18 }
            : { repeat: Infinity, duration: 2.8, ease: "easeInOut" }
        }
        className={`pointer-events-none absolute inset-0 rounded-full border ${palette.ringColor}`}
      />

      <motion.div
        animate={{
          scale:
            isSpeaking || isListening
              ? 0.92 + amplitude * 0.28
              : [1.05, 0.92, 1.05],
          opacity:
            isSpeaking || isListening
              ? 0.35 + amplitude * 0.45
              : [0.25, 0.55, 0.25],
        }}
        transition={
          isSpeaking || isListening
            ? { type: "spring", stiffness: 240, damping: 20 }
            : { repeat: Infinity, duration: 2.8, ease: "easeInOut" }
        }
        className={`pointer-events-none absolute inset-3 rounded-full border ${palette.ringColor}`}
      />

      <motion.div
        animate={{
          rotate: -360,
          scale: 1 + amplitude * 0.14,
        }}
        transition={{
          rotate: {
            repeat: Infinity,
            duration: isProcessing ? 2.4 : 12,
            ease: "linear",
          },
          scale: { type: "spring", stiffness: 240, damping: 22 },
        }}
        style={{ background: palette.secondaryHalo }}
        className={`pointer-events-none absolute rounded-full p-[1.5px] opacity-75 ${secondaryHaloSize}`}
      >
        <div className="size-full rounded-full bg-background/95" />
      </motion.div>

      <motion.div
        animate={{
          rotate: 360,
          scale: 1 + amplitude * 0.18,
        }}
        transition={{
          rotate: {
            repeat: Infinity,
            duration: isProcessing ? 1.6 : isSpeaking || isListening ? 4 : 7,
            ease: "linear",
          },
          scale: { type: "spring", stiffness: 240, damping: 22 },
        }}
        style={{ background: palette.halo }}
        className={`pointer-events-none absolute rounded-full p-[2px] opacity-95 ${haloSize}`}
      >
        <div className="size-full rounded-full bg-background/90" />
      </motion.div>

      <motion.div
        animate={{
          scale:
            isSpeaking || isListening
              ? 1 + amplitude * 0.24
              : [1, 1.06, 1],
        }}
        transition={
          isSpeaking || isListening
            ? { type: "spring", stiffness: 300, damping: 18 }
            : { repeat: Infinity, duration: 2.4, ease: "easeInOut" }
        }
        style={{ background: palette.core }}
        className={`relative flex items-center justify-center rounded-full text-white ${coreSize} ${palette.glow}`}
      >
        <span className="pointer-events-none absolute inset-2 rounded-full border border-white/15" />
        <Icon
          className={`relative z-10 drop-shadow ${iconSize} ${
            isProcessing ? "animate-spin" : ""
          }`}
        />
      </motion.div>
    </div>
  );

  if (!onClick) {
    return content;
  }

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={ariaLabel || "Control de voz"}
      className="group relative rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60"
    >
      {content}
    </button>
  );
}
