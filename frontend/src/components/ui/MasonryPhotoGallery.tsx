import { Building2, Expand, ImageOff, Pause, Play } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import Masonry from "react-masonry-css";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { Photo } from "@/types/events";

interface MasonryPhotoGalleryProps {
  photos: Photo[];
  onSelectPhoto: (index: number) => void;
  className?: string;
}

const MASONRY_BREAKPOINTS = {
  default: 3,
  1100: 3,
  768: 2,
  480: 1,
};

interface MasonryPhotoTileProps {
  photo: Photo;
  index: number;
  onSelect: (index: number) => void;
  onImageLoaded: () => void;
}

function MasonryPhotoTile({
  photo,
  index,
  onSelect,
  onImageLoaded,
}: MasonryPhotoTileProps) {
  const [failed, setFailed] = useState(false);
  const hasValidSrc = Boolean(photo.url_imagen && photo.url_imagen.trim() && !failed);

  return (
    <button
      type="button"
      onClick={() => onSelect(index)}
      aria-label={`Ver foto: ${photo.titulo}`}
      className="group relative block w-full overflow-hidden rounded-xl border border-border/60 bg-muted text-left shadow-sm transition-shadow duration-200 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {hasValidSrc ? (
        <img
          src={photo.url_imagen}
          alt={photo.titulo}
          loading={index < 6 ? "eager" : "lazy"}
          onLoad={onImageLoaded}
          onError={() => {
            setFailed(true);
            onImageLoaded();
          }}
          className="block h-auto w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        />
      ) : (
        <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 bg-muted/60 p-4 text-center">
          <div className="flex size-10 items-center justify-center rounded-xl border border-border bg-card text-muted-foreground">
            {photo.url_imagen ? (
              <ImageOff className="size-4" />
            ) : (
              <Building2 className="size-4" />
            )}
          </div>
          <p className="line-clamp-1 max-w-[200px] text-xs font-medium text-foreground">
            {photo.titulo}
          </p>
        </div>
      )}

      <div className="pointer-events-none absolute inset-0 flex flex-col justify-between bg-gradient-to-t from-black/70 via-black/15 to-transparent p-3 opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100">
        <div className="flex justify-end">
          <span className="flex size-7 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-sm">
            <Expand className="size-3.5" />
          </span>
        </div>
        <div className="space-y-1">
          <Badge
            variant="secondary"
            className="bg-black/55 text-[10px] capitalize text-white backdrop-blur-sm"
          >
            {photo.categoria}
          </Badge>
          <p className="line-clamp-2 text-xs font-medium leading-snug text-white drop-shadow-sm">
            {photo.titulo}
          </p>
        </div>
      </div>
    </button>
  );
}

export function MasonryPhotoGallery({
  photos,
  onSelectPhoto,
  className,
}: MasonryPhotoGalleryProps) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);

  const [hasOverflow, setHasOverflow] = useState(false);
  const [isPausedByUser, setIsPausedByUser] = useState(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false
  );
  const [isHovering, setIsHovering] = useState(false);

  const scrollPosRef = useRef(0);
  const dirRef = useRef<1 | -1>(1);
  const pauseUntilRef = useRef(0);

  const measureOverflow = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const maxScroll = el.scrollHeight - el.clientHeight;
    setHasOverflow(maxScroll > 12);
    if (scrollPosRef.current > maxScroll) {
      scrollPosRef.current = Math.max(0, maxScroll);
    }
  }, []);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (el) {
      el.scrollTop = 0;
    }
    scrollPosRef.current = 0;
    dirRef.current = 1;
    pauseUntilRef.current = performance.now() + 900;
    measureOverflow();
  }, [photos, measureOverflow]);

  useEffect(() => {
    const container = scrollContainerRef.current;
    const content = contentRef.current;
    if (!container || !content || typeof ResizeObserver === "undefined") return;

    const observer = new ResizeObserver(() => {
      measureOverflow();
    });
    observer.observe(container);
    observer.observe(content);
    return () => observer.disconnect();
  }, [measureOverflow]);

  useEffect(() => {
    if (!hasOverflow || isPausedByUser || isHovering) return;

    const el = scrollContainerRef.current;
    if (!el) return;

    let rafId = 0;
    let lastTime = performance.now();
    scrollPosRef.current = el.scrollTop;

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const maxScroll = el.scrollHeight - el.clientHeight;
      if (maxScroll > 12 && now >= pauseUntilRef.current) {

        const speed = dirRef.current === 1 ? 36 : 150;
        let next = scrollPosRef.current + dirRef.current * speed * dt;

        if (next >= maxScroll) {
          next = maxScroll;
          dirRef.current = -1;
          pauseUntilRef.current = now + 1400;
        } else if (next <= 0) {
          next = 0;
          dirRef.current = 1;
          pauseUntilRef.current = now + 1000;
        }

        scrollPosRef.current = next;
        el.scrollTop = next;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [hasOverflow, isPausedByUser, isHovering]);

  const handleManualScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;

    if (Math.abs(el.scrollTop - scrollPosRef.current) > 4) {
      scrollPosRef.current = el.scrollTop;
      pauseUntilRef.current = performance.now() + 3500;
    }
  };

  return (
    <div
      className={cn("relative w-full", className)}
      onMouseEnter={() => setIsHovering(true)}
      onMouseLeave={() => setIsHovering(false)}
    >

      {hasOverflow && (
        <div className="mb-2.5 flex items-center justify-end">
          <button
            type="button"
            onClick={() => setIsPausedByUser((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-card/80 px-3 py-1 text-[11px] font-medium text-muted-foreground backdrop-blur-sm transition hover:border-border hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {isPausedByUser ? (
              <>
                <Play className="size-3" />
                Reanudar desplazamiento
              </>
            ) : (
              <>
                <Pause className="size-3" />
                Pausar desplazamiento
              </>
            )}
          </button>
        </div>
      )}

      <div className="relative">
        <div
          ref={scrollContainerRef}
          onScroll={handleManualScroll}
          style={{
            scrollbarGutter: "stable",
            overscrollBehavior: "contain",
          }}
          className="max-h-[calc(100dvh-14.5rem)] min-h-[360px] w-full overflow-y-auto pr-1"
        >
          <div ref={contentRef} className="pb-4">
            <Masonry
              breakpointCols={MASONRY_BREAKPOINTS}
              className="masonry-grid"
              columnClassName="masonry-grid_column"
            >
              {photos.map((photo, index) => (
                <MasonryPhotoTile
                  key={`${photo.venue_id}-${photo.url_imagen}-${index}`}
                  photo={photo}
                  index={index}
                  onSelect={onSelectPhoto}
                  onImageLoaded={measureOverflow}
                />
              ))}
            </Masonry>
          </div>
        </div>

        {hasOverflow && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-background via-background/60 to-transparent"
          />
        )}
      </div>
    </div>
  );
}
