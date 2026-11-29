import { GalleryHorizontal, Orbit } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { MediaFrame } from "@/components/ui/MediaFrame";
import { cn } from "@/lib/utils";
import type { Photo } from "@/types/events";

interface CircularCarousel3DProps {
  photos: Photo[];
  activeIndex: number;
  onActiveIndexChange: (index: number) => void;
  onExpandPhoto?: (photo: Photo) => void;
  autoPlayIntervalMs?: number;
  stageClassName?: string;
}

interface RingSlot {
  photo: Photo;
  originalIndex: number;
  slotIndex: number;
}

function buildRingSlots(photos: Photo[]): RingSlot[] {
  if (photos.length === 0) return [];
  const targetCount = Math.min(10, Math.max(7, photos.length));
  const slots: RingSlot[] = [];
  for (let i = 0; i < targetCount; i += 1) {
    const originalIndex = i % photos.length;
    slots.push({
      photo: photos[originalIndex],
      originalIndex,
      slotIndex: i,
    });
  }
  return slots;
}

export function CircularCarousel3D({
  photos,
  onActiveIndexChange,
  onExpandPhoto,
  stageClassName,
}: CircularCarousel3DProps) {
  const total = photos.length;
  const canUseCircular = total <= 10;
  const [manualMode, setManualMode] = useState<"circular" | "linear">("linear");
  const effectiveMode: "circular" | "linear" = canUseCircular ? manualMode : "linear";

  const ringItems = useMemo(
    () => (effectiveMode === "circular" ? buildRingSlots(photos) : []),
    [photos, effectiveMode]
  );
  const ringCount = ringItems.length;

  const [hoveredSlot, setHoveredSlot] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [rotationDeg, setRotationDeg] = useState(0);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [maxLinearOffset, setMaxLinearOffset] = useState(0);
  const [linearOffsetPx, setLinearOffsetPx] = useState(0);
  const linearOffsetRef = useRef(0);
  const linearDirRef = useRef<1 | -1>(1);
  const linearPauseUntilRef = useRef(0);

  const dragStartXRef = useRef(0);
  const dragStartValRef = useRef(0);
  const dragMovedRef = useRef(false);

  useEffect(() => {
    setHoveredSlot(null);
    setRotationDeg(0);
    linearOffsetRef.current = 0;
    linearDirRef.current = 1;
    linearPauseUntilRef.current = 0;
    setLinearOffsetPx(0);
  }, [photos, effectiveMode]);

  useEffect(() => {
    if (effectiveMode !== "linear") return;

    const measure = () => {
      const stageW = stageRef.current?.clientWidth ?? 0;
      const trackW = trackRef.current?.scrollWidth ?? 0;
      const nextMax = Math.max(0, trackW - stageW);
      setMaxLinearOffset(nextMax);
      if (linearOffsetRef.current > nextMax) {
        linearOffsetRef.current = nextMax;
        setLinearOffsetPx(nextMax);
      }
    };

    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [effectiveMode, photos.length]);

  useEffect(() => {
    if (effectiveMode !== "circular") return;
    if (hoveredSlot !== null || isDragging || ringCount === 0) return;

    let rafId = 0;
    let lastTime = performance.now();
    const degPerSecond = 13;

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      setRotationDeg((prev) => prev - degPerSecond * dt);
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [effectiveMode, hoveredSlot, isDragging, ringCount]);

  useEffect(() => {
    if (effectiveMode !== "linear") return;
    if (hoveredSlot !== null || isDragging || maxLinearOffset <= 0) return;

    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      if (now >= linearPauseUntilRef.current) {
        const speed = linearDirRef.current === 1 ? 55 : 150;
        let next = linearOffsetRef.current + linearDirRef.current * speed * dt;
        if (next >= maxLinearOffset) {
          next = maxLinearOffset;
          linearDirRef.current = -1;
          linearPauseUntilRef.current = now + 1200;
        } else if (next <= 0) {
          next = 0;
          linearDirRef.current = 1;
          linearPauseUntilRef.current = now + 800;
        }
        linearOffsetRef.current = next;
        setLinearOffsetPx(next);
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [effectiveMode, hoveredSlot, isDragging, maxLinearOffset]);

  if (total === 0) return null;

  const arcPerCard = 340;
  const radiusPx = Math.max(
    410,
    Math.round((ringCount * arcPerCard) / (2 * Math.PI))
  );
  const stepDeg = ringCount > 0 ? 360 / ringCount : 36;

  const hoveredPhoto =
    hoveredSlot !== null
      ? effectiveMode === "circular"
        ? ringItems[hoveredSlot]?.photo ?? null
        : photos[hoveredSlot] ?? null
      : null;

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("[data-carousel-control]")) return;
    setIsDragging(true);
    dragStartXRef.current = e.clientX;
    dragStartValRef.current =
      effectiveMode === "circular" ? rotationDeg : linearOffsetRef.current;
    dragMovedRef.current = false;
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    const deltaX = e.clientX - dragStartXRef.current;
    if (Math.abs(deltaX) > 6) {
      dragMovedRef.current = true;
    }
    if (effectiveMode === "circular") {
      setRotationDeg(dragStartValRef.current + deltaX * 0.35);
    } else {
      const clamped = Math.max(
        0,
        Math.min(maxLinearOffset, dragStartValRef.current - deltaX)
      );
      linearOffsetRef.current = clamped;
      setLinearOffsetPx(clamped);
    }
  };

  const handleStagePointerEnd = () => {
    if (!isDragging) return;
    setIsDragging(false);
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (effectiveMode !== "linear" || maxLinearOffset <= 0) return;
    const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (Math.abs(delta) < 1) return;
    const clamped = Math.max(
      0,
      Math.min(maxLinearOffset, linearOffsetRef.current + delta)
    );
    linearOffsetRef.current = clamped;
    setLinearOffsetPx(clamped);
  };

  const linearProgressPct =
    maxLinearOffset > 0
      ? Math.round((linearOffsetPx / maxLinearOffset) * 100)
      : 100;

  return (
    <div className="space-y-3">
      <div
        ref={stageRef}
        onPointerDown={handleStagePointerDown}
        onPointerMove={handleStagePointerMove}
        onPointerUp={handleStagePointerEnd}
        onPointerCancel={handleStagePointerEnd}
        onWheel={handleWheel}
        className={cn(
          "relative flex h-[460px] w-full cursor-grab items-center justify-center overflow-hidden select-none active:cursor-grabbing sm:h-[540px] lg:h-[580px]",
          stageClassName
        )}
        style={effectiveMode === "circular" ? { perspective: "1200px" } : undefined}
      >

        {canUseCircular && total > 1 && (
          <button
            type="button"
            data-carousel-control="true"
            onClick={() =>
              setManualMode((prev) => (prev === "circular" ? "linear" : "circular"))
            }
            className="absolute top-3 right-3 z-30 inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-background/75 px-3 py-1 text-[11px] font-medium text-muted-foreground backdrop-blur-md transition hover:border-border hover:text-foreground"
          >
            {effectiveMode === "circular" ? (
              <>
                <GalleryHorizontal className="size-3.5" />
                Ver lineal
              </>
            ) : (
              <>
                <Orbit className="size-3.5" />
                Ver circular 3D
              </>
            )}
          </button>
        )}

        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-10 left-1/2 h-20 w-[65%] -translate-x-1/2 rounded-full bg-foreground/[0.04] blur-2xl"
        />

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 z-20 w-20 bg-gradient-to-r from-background via-background/70 to-transparent sm:w-36"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 z-20 w-20 bg-gradient-to-l from-background via-background/70 to-transparent sm:w-36"
        />

        {effectiveMode === "circular" ? (

          <div
            className="relative flex h-full w-full items-center justify-center"
            style={{
              transformStyle: "preserve-3d",
              transform: `translateZ(-${Math.round(radiusPx * 0.58)}px) rotateX(-7deg) rotateY(${rotationDeg}deg)`,
            }}
          >
            {ringItems.map((slot, i) => {
              const thetaDeg = stepDeg * i;
              const worldAngleRad = ((thetaDeg + rotationDeg) * Math.PI) / 180;
              const depthCos = Math.cos(worldAngleRad);
              const isHovered = hoveredSlot === i;

              const baseOpacity =
                depthCos >= 0.15
                  ? 0.78 + depthCos * 0.22
                  : 0.24 + ((depthCos + 1) / 2) * 0.44;
              const opacity = isHovered
                ? 1
                : hoveredSlot !== null
                  ? baseOpacity * 0.75
                  : baseOpacity;
              const blurPx = isHovered
                ? 0
                : depthCos >= 0.15
                  ? 0
                  : Math.min(4.5, (1 - depthCos) * 1.8);

              const transformValue = isHovered
                ? `rotateY(${thetaDeg}deg) translateZ(${radiusPx + 76}px) translateY(-10px) scale(1.15)`
                : `rotateY(${thetaDeg}deg) translateZ(${radiusPx}px) scale(0.94)`;

              return (
                <div
                  key={`ring-slot-${slot.slotIndex}`}
                  onMouseEnter={() => {
                    setHoveredSlot(i);
                    onActiveIndexChange(slot.originalIndex);
                  }}
                  onMouseLeave={() => {
                    setHoveredSlot((prev) => (prev === i ? null : prev));
                  }}
                  style={{
                    transform: transformValue,
                    opacity,
                    filter: blurPx > 0 ? `blur(${blurPx.toFixed(1)}px)` : "none",
                    transformStyle: "preserve-3d",
                    zIndex: isHovered ? 40 : undefined,
                  }}
                  className="absolute h-[210px] w-[190px] transition-all duration-300 ease-out sm:h-[255px] sm:w-[230px] lg:h-[275px] lg:w-[248px]"
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (dragMovedRef.current) return;
                      onActiveIndexChange(slot.originalIndex);
                      onExpandPhoto?.(slot.photo);
                    }}
                    aria-label={slot.photo.titulo}
                    className={`relative block h-full w-full overflow-hidden rounded-[28px] text-left transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                      isHovered
                        ? "ring-1 ring-inset ring-foreground/35 shadow-2xl dark:shadow-[0_24px_60px_-12px_rgba(0,0,0,0.85)]"
                        : "ring-1 ring-inset ring-foreground/15 shadow-lg"
                    }`}
                  >
                    <MediaFrame
                      src={slot.photo.url_imagen}
                      alt={slot.photo.titulo}
                      subtitle={slot.photo.categoria}
                      className="h-full w-full"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-black/15 via-transparent to-white/[0.1] dark:from-black/25 dark:to-white/[0.12]"
                    />
                    {isHovered && (
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 border-t border-border/60 bg-background/80 px-3.5 py-2.5 backdrop-blur-md">
                        <p className="truncate text-xs font-medium text-foreground">
                          {slot.photo.titulo}
                        </p>
                        <p className="truncate text-[10px] capitalize text-muted-foreground">
                          {slot.photo.categoria}
                        </p>
                      </div>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        ) : (

          <div className="relative flex h-full w-full items-center overflow-hidden">
            <div
              ref={trackRef}
              style={{
                transform: `translate3d(-${linearOffsetPx}px, 0px, 0px)`,
              }}
              className="flex items-center gap-7 px-16 sm:px-24"
            >
              {photos.map((photo, idx) => {
                const isHovered = hoveredSlot === idx;
                return (
                  <div
                    key={`linear-slot-${photo.url_imagen}-${idx}`}
                    onMouseEnter={() => {
                      setHoveredSlot(idx);
                      onActiveIndexChange(idx);
                    }}
                    onMouseLeave={() => {
                      setHoveredSlot((prev) => (prev === idx ? null : prev));
                    }}
                    className={`relative h-[240px] w-[215px] shrink-0 transition-all duration-300 ease-out sm:h-[295px] sm:w-[255px] ${
                      isHovered
                        ? "z-30 -translate-y-3 scale-[1.08] opacity-100"
                        : hoveredSlot !== null
                          ? "opacity-70"
                          : "opacity-95"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (dragMovedRef.current) return;
                        onActiveIndexChange(idx);
                        onExpandPhoto?.(photo);
                      }}
                      aria-label={photo.titulo}
                      className={`relative block h-full w-full overflow-hidden rounded-[28px] text-left transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                        isHovered
                          ? "ring-1 ring-inset ring-foreground/35 shadow-2xl dark:shadow-[0_24px_60px_-12px_rgba(0,0,0,0.85)]"
                          : "ring-1 ring-inset ring-foreground/15 shadow-lg"
                      }`}
                    >
                      <MediaFrame
                        src={photo.url_imagen}
                        alt={photo.titulo}
                        subtitle={photo.categoria}
                        className="h-full w-full"
                      />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-black/15 via-transparent to-white/[0.1] dark:from-black/25 dark:to-white/[0.12]"
                      />
                      {isHovered && (
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 border-t border-border/60 bg-background/80 px-3.5 py-2.5 backdrop-blur-md">
                          <p className="truncate text-xs font-medium text-foreground">
                            {photo.titulo}
                          </p>
                          <p className="truncate text-[10px] capitalize text-muted-foreground">
                            {photo.categoria}
                          </p>
                        </div>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <div className="flex h-6 items-center justify-center text-center">
        {hoveredPhoto ? (
          <p className="text-xs text-foreground">
            <span className="font-medium">{hoveredPhoto.titulo}</span>
            <span className="mx-2 text-muted-foreground">•</span>
            <span className="capitalize text-muted-foreground">
              {hoveredPhoto.categoria}
            </span>
          </p>
        ) : effectiveMode === "linear" ? (
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <div className="h-1 w-28 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-foreground/60 transition-[width] duration-150"
                style={{ width: `${linearProgressPct}%` }}
              />
            </div>
            <span>
              {total} imágenes • Pasa el cursor para explorar o arrastra para recorrer
            </span>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            Pasa el cursor sobre una imagen para explorarla • Arrastra para girar
          </p>
        )}
      </div>
    </div>
  );
}
