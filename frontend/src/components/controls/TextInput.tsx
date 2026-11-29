import { Send } from "lucide-react";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { wsClient } from "@/services/websocket";
import { useAppStore } from "@/store/useAppStore";

export function TextInput() {
  const [text, setText] = useState("");
  const connectionState = useAppStore((s) => s.connectionState);
  const addUserMessage = useAppStore((s) => s.addUserMessage);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || connectionState !== "connected") return;
    addUserMessage(trimmed, "text");
    wsClient.send({ type: "TEXT_MESSAGE", text: trimmed });
    setText("");
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-1 items-center gap-2">
      <input
        type="text"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Escribe sobre salones, precios o fechas..."
        aria-label="Mensaje para el asistente"
        disabled={connectionState !== "connected"}
        className="h-9 flex-1 rounded-lg border border-input bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none disabled:opacity-50"
      />
      <Button
        type="submit"
        size="icon"
        disabled={!text.trim() || connectionState !== "connected"}
        aria-label="Enviar mensaje"
      >
        <Send className="size-4" />
      </Button>
    </form>
  );
}
