import { AnimatePresence, motion } from "framer-motion";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { MediaFrame } from "@/components/ui/MediaFrame";
import type { Photo } from "@/types/events";

interface PhotoLightboxProps {
  photos: Photo[];
  selectedIndex: number | null;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
}

export function PhotoLightbox({
  photos,
  selectedIndex,
  onClose,
  onPrev,
  onNext,
}: PhotoLightboxProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const selectedPhoto =
    selectedIndex !== null ? photos[selectedIndex] ?? null : null;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (selectedPhoto && !dialog.open) {
      dialog.showModal();
    } else if (!selectedPhoto && dialog.open) {
      dialog.close();
    }
  }, [selectedPhoto]);

  useEffect(() => {
    if (selectedIndex === null) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        onPrev();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        onNext();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedIndex, onPrev, onNext]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || "closedBy" in HTMLDialogElement.prototype) return;

    const isOutside = (event: PointerEvent) => {
      const rect = dialog.getBoundingClientRect();
      return (
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
      );
    };

    let pressedOutside = false;
    const onPointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener("pointerdown", onPointerDown);
    dialog.addEventListener("pointerup", onPointerUp);
    return () => {
      dialog.removeEventListener("pointerdown", onPointerDown);
      dialog.removeEventListener("pointerup", onPointerUp);
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="lightbox-title"
      onClose={onClose}
      {...({ closedby: "any" } as Record<string, string>)}
      className="m-auto w-[min(94vw,960px)] overflow-hidden rounded-2xl border border-border bg-card p-0 text-card-foreground shadow-2xl backdrop:bg-black/80 backdrop:backdrop-blur-sm"
    >
      {selectedPhoto && selectedIndex !== null && (
        <div className="flex flex-col">
          <div className="flex items-center justify-between gap-4 border-b border-border px-4 py-3">
            <div className="flex min-w-0 items-center gap-2">
              <Badge variant="secondary" className="shrink-0 capitalize">
                {selectedPhoto.categoria}
              </Badge>
              <h1
                id="lightbox-title"
                className="truncate text-sm font-semibold text-foreground"
              >
                {selectedPhoto.titulo}
              </h1>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {photos.length > 1 && (
                <span className="text-xs font-medium tabular-nums text-muted-foreground">
                  {selectedIndex + 1} / {photos.length}
                </span>
              )}
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                autoFocus
                onClick={() => dialogRef.current?.close()}
                aria-label="Cerrar vista ampliada"
              >
                <X className="size-4" />
              </Button>
            </div>
          </div>

          <div className="relative flex min-h-[300px] max-h-[76vh] items-center justify-center overflow-hidden bg-background">
            {photos.length > 1 && (
              <Button
                type="button"
                variant="secondary"
                size="icon"
                onClick={onPrev}
                aria-label="Foto anterior"
                className="absolute left-3 z-10 rounded-full border border-border/70 bg-background/80 shadow-md backdrop-blur-sm hover:bg-background"
              >
                <ChevronLeft className="size-5" />
              </Button>
            )}

            <AnimatePresence mode="wait">
              <motion.div
                key={`${selectedPhoto.url_imagen}-${selectedIndex}`}
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -12 }}
                transition={{ duration: 0.16, ease: "easeOut" }}
                className="w-full"
              >
                <MediaFrame
                  src={selectedPhoto.url_imagen}
                  alt={selectedPhoto.titulo}
                  subtitle={selectedPhoto.categoria}
                  loading="eager"
                  className="mx-auto max-h-[76vh] w-full"
                  imgClassName="max-h-[76vh] w-auto mx-auto object-contain"
                />
              </motion.div>
            </AnimatePresence>

            {photos.length > 1 && (
              <Button
                type="button"
                variant="secondary"
                size="icon"
                onClick={onNext}
                aria-label="Siguiente foto"
                className="absolute right-3 z-10 rounded-full border border-border/70 bg-background/80 shadow-md backdrop-blur-sm hover:bg-background"
              >
                <ChevronRight className="size-5" />
              </Button>
            )}
          </div>

          {photos.length > 1 && (
            <div className="flex items-center justify-between border-t border-border bg-card/80 px-4 py-2.5">
              <Button type="button" variant="outline" size="sm" onClick={onPrev}>
                <ChevronLeft className="size-4" />
                Anterior
              </Button>
              <span className="text-xs text-muted-foreground tabular-nums">
                Foto {selectedIndex + 1} de {photos.length}
              </span>
              <Button type="button" variant="outline" size="sm" onClick={onNext}>
                Siguiente
                <ChevronRight className="size-4" />
              </Button>
            </div>
          )}
        </div>
      )}
    </dialog>
  );
}
