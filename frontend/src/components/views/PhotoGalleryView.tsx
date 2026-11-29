import { AnimatePresence, motion } from "framer-motion";
import { ImageOff } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { MasonryPhotoGallery } from "@/components/ui/MasonryPhotoGallery";
import { GALLERY_CATEGORIES } from "@/components/views/gallery/galleryCategories";
import { PhotoLightbox } from "@/components/views/gallery/PhotoLightbox";
import { wsClient } from "@/services/websocket";
import type { Photo, PhotoGalleryPayload } from "@/types/events";

interface PhotoGalleryViewProps {
  payload?: Partial<PhotoGalleryPayload>;
}

export function PhotoGalleryView({ payload }: PhotoGalleryViewProps) {
  const venue = payload?.venue ?? null;
  const rawCategory = (payload?.category || "salon").toLowerCase();
  const activeCategory = rawCategory === "todas" ? "salon" : rawCategory;
  const allPhotos: Photo[] = Array.isArray(payload?.photos) ? payload.photos : [];
  const photos: Photo[] =
    rawCategory === "todas"
      ? allPhotos.filter((p) => p.categoria?.toLowerCase() === "salon")
      : allPhotos;

  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  useEffect(() => {
    setSelectedIndex(null);
  }, [activeCategory, venue?.id, photos.length]);

  const goToPrevPhoto = useCallback(() => {
    if (photos.length <= 1) return;
    setSelectedIndex((prev) =>
      prev === null ? 0 : (prev - 1 + photos.length) % photos.length
    );
  }, [photos.length]);

  const goToNextPhoto = useCallback(() => {
    if (photos.length <= 1) return;
    setSelectedIndex((prev) =>
      prev === null ? 0 : (prev + 1) % photos.length
    );
  }, [photos.length]);

  const handleCategoryChange = (category: string) => {
    wsClient.send({
      type: "UI_USER_ACTION",
      action: "OPEN_GALLERY",
      salon_id: venue?.id,
      category,
    });
  };

  return (
    <div className="relative flex min-h-[calc(100vh-11rem)] w-full flex-col items-start justify-center gap-8 lg:flex-row lg:items-start lg:justify-between">
      <div className="flex min-w-0 w-full flex-1 flex-col justify-center">
        <AnimatePresence mode="wait">
          <motion.div
            key={`${activeCategory}-${venue?.id ?? "all"}`}
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.22, ease: "easeOut" }}
          >
            {photos.length === 0 ? (
              <Card className="border-dashed py-14 text-center">
                <CardContent className="flex flex-col items-center justify-center">
                  <ImageOff className="mb-3 size-10 text-muted-foreground" />
                  <p className="text-sm font-medium text-foreground">
                    No encontramos fotografías en esta categoría.
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Prueba seleccionando otra categoría o regresando a todos los salones.
                  </p>
                </CardContent>
              </Card>
            ) : (
              <MasonryPhotoGallery
                photos={photos}
                onSelectPhoto={setSelectedIndex}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      <aside className="flex w-full shrink-0 flex-col justify-center gap-3 self-center lg:w-[265px]">
        <div className="flex items-center justify-between px-1">
          <span className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
            Categorías
          </span>
          <Badge variant="secondary">
            {photos.length} {photos.length === 1 ? "foto" : "fotos"}
          </Badge>
        </div>

        <div
          role="tablist"
          aria-orientation="vertical"
          aria-label="Filtrar galería por categoría"
          className="flex flex-col gap-2"
        >
          {GALLERY_CATEGORIES.map((cat) => {
            const active = activeCategory === cat.id;
            const Icon = cat.icon;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleCategoryChange(cat.id)}
                className={`group relative flex w-full items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  active
                    ? "border-primary bg-primary text-primary-foreground shadow-lg lg:-translate-x-2"
                    : "border-border/70 bg-card/60 text-muted-foreground backdrop-blur-sm hover:bg-muted/70 hover:text-foreground lg:hover:-translate-x-1"
                }`}
              >
                <span
                  className={`flex size-7 shrink-0 items-center justify-center rounded-lg text-xs font-semibold tabular-nums transition-colors ${
                    active
                      ? "bg-primary-foreground/15 text-primary-foreground"
                      : "bg-muted text-muted-foreground group-hover:text-foreground"
                  }`}
                >
                  {cat.step}
                </span>

                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold">{cat.label}</p>
                  <p className="truncate text-[10px] opacity-75">{cat.subtitle}</p>
                </div>

                <Icon className="size-3.5 shrink-0 opacity-75" />
              </button>
            );
          })}
        </div>
      </aside>

      <PhotoLightbox
        photos={photos}
        selectedIndex={selectedIndex}
        onClose={() => setSelectedIndex(null)}
        onPrev={goToPrevPhoto}
        onNext={goToNextPhoto}
      />
    </div>
  );
}
