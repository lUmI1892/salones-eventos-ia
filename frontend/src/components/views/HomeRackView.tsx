import { motion } from "framer-motion";
import { ArrowUpRight, Building2, Images, Info, MapPin, Package, Users } from "lucide-react";
import { MediaFrame } from "@/components/ui/MediaFrame";
import { cn } from "@/lib/utils";
import { wsClient } from "@/services/websocket";
import type { HomeRackPayload, Venue } from "@/types/events";

interface HomeRackViewProps {
  payload?: Partial<HomeRackPayload>;
}

function getVenuePhotos(venue: Venue): string[] {
  const raw = [venue.foto_portada, ...(venue.photos_urls ?? [])];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const url of raw) {
    const trimmed = typeof url === "string" ? url.trim() : "";
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      result.push(trimmed);
    }
  }
  return result;
}

interface VenuePhotoStackProps {
  venue: Venue;
}

function VenuePhotoStack({ venue }: VenuePhotoStackProps) {
  const photos = getVenuePhotos(venue);
  const coverPhoto = photos[0] ?? venue.foto_portada;
  const extraPhotos = photos.slice(1, 3);

  return (
    <div className="px-3 pt-3.5">
      <div className="relative aspect-video w-full">
        {extraPhotos[1] && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-0 translate-x-2 -translate-y-2 rotate-[1.8deg] overflow-hidden rounded-xl border border-background/90 bg-muted shadow-sm transition-transform duration-300 ease-out group-hover:translate-x-2.5 group-hover:-translate-y-2.5 group-hover:rotate-[2.8deg]"
          >
            <img
              src={extraPhotos[1]}
              alt=""
              loading="lazy"
              onError={(e) => {
                e.currentTarget.style.display = "none";
              }}
              className="aspect-video h-full w-full object-cover brightness-[0.82] saturate-[0.9]"
            />
          </div>
        )}

        {extraPhotos[0] && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10 translate-x-1 -translate-y-1 rotate-[0.9deg] overflow-hidden rounded-xl border border-background/90 bg-muted shadow-sm transition-transform duration-300 ease-out group-hover:translate-x-1.5 group-hover:-translate-y-1.5 group-hover:rotate-[1.4deg]"
          >
            <img
              src={extraPhotos[0]}
              alt=""
              loading="lazy"
              onError={(e) => {
                e.currentTarget.style.display = "none";
              }}
              className="aspect-video h-full w-full object-cover brightness-[0.9] saturate-[0.95]"
            />
          </div>
        )}

        <div
          className={cn(
            "relative z-20 h-full w-full overflow-hidden rounded-xl border border-border/60 bg-muted",
            extraPhotos.length > 0 && "border-background/95 shadow-md ring-1 ring-border/60"
          )}
        >
          <MediaFrame
            src={coverPhoto}
            alt={venue.nombre}
            subtitle={`${venue.capacidad_min}–${venue.capacidad_max} invitados • ${venue.sucursal}`}
            className="h-full w-full"
            imgClassName="aspect-video object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
          />

          {photos.length > 1 && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute right-2 bottom-2 z-30 inline-flex items-center gap-1 rounded-full bg-black/65 px-2 py-0.5 text-[10px] font-medium tabular-nums text-white backdrop-blur-sm"
            >
              <Images className="size-3" />
              {photos.length}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

export function HomeRackView({ payload }: HomeRackViewProps) {
  const venues: Venue[] = Array.isArray(payload?.venues) ? payload.venues : [];

  if (venues.length === 0) {
    return (
      <div className="flex min-h-[calc(100dvh-12rem)] w-full flex-col items-center justify-center py-8 text-center">
        <div className="flex max-w-sm flex-col items-center rounded-[28px] border border-dashed border-border/80 bg-card/50 px-8 py-12 backdrop-blur-sm">
          <div className="mb-4 flex size-12 items-center justify-center rounded-2xl border border-border bg-muted/70 text-muted-foreground">
            <Building2 className="size-6" />
          </div>
          <p className="text-sm font-medium text-foreground">
            Cargando catálogo de salones...
          </p>
          <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
            Asegúrate de que el backend esté conectado para mostrar los espacios disponibles.
          </p>
        </div>
      </div>
    );
  }

  const handleSelectVenue = (salonId: string | number) => {
    wsClient.send({
      type: "UI_USER_ACTION",
      action: "SELECT_VENUE",
      salon_id: salonId,
    });
  };

  const handleVenueAction = (
    action: "OPEN_VENUE_DETAILS" | "OPEN_MAP" | "OPEN_PACKAGES" | "OPEN_GALLERY",
    salonId: string | number
  ) => {
    wsClient.send({
      type: "UI_USER_ACTION",
      action,
      salon_id: salonId,
      ...(action === "OPEN_GALLERY" ? { category: "salon" } : {}),
    });
  };

  return (
    <div className="relative flex min-h-[calc(100dvh-12rem)] w-full flex-col justify-center py-4">
      <div className="relative z-10 mx-auto grid w-full max-w-[1200px] grid-cols-[repeat(auto-fit,minmax(min(100%,280px),350px))] justify-center gap-6">
        {venues.map((venue, index) => {
          const stepLabel = String(index + 1).padStart(2, "0");
          return (
            <motion.div
              key={venue.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.25,
                delay: index * 0.05,
                ease: "easeOut",
              }}
            >
              <article className="group @container relative flex h-full flex-col overflow-clip rounded-2xl border border-border/80 bg-card text-card-foreground shadow-sm transition-all duration-200 ease-out hover:-translate-y-1 hover:border-foreground/25 hover:shadow-lg has-[h3>button:focus-visible]:ring-2 has-[h3>button:focus-visible]:ring-ring">
                <VenuePhotoStack venue={venue} />

                <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex min-w-0 items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                      <span className="font-semibold tabular-nums text-foreground/75">
                        {stepLabel}
                      </span>
                      <span aria-hidden="true">•</span>
                      <span className="truncate">{venue.sucursal}</span>
                    </span>

                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium tabular-nums text-muted-foreground">
                      <Users className="size-3" />
                      {venue.capacidad_min}–{venue.capacidad_max}
                    </span>
                  </div>

                  <div className="flex items-end justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <h3 className="truncate text-sm font-semibold tracking-tight text-foreground @[270px]:text-base">
                        <button
                          type="button"
                          onClick={() => handleSelectVenue(venue.id)}
                          className="w-full truncate text-left focus-visible:outline-none after:absolute after:inset-0 after:content-['']"
                        >
                          {venue.nombre}
                        </button>
                      </h3>

                      {venue.direccion && (
                        <p className="flex items-center gap-1 truncate text-[11px] text-muted-foreground">
                          <MapPin className="size-3 shrink-0" />
                          <span className="truncate">{venue.direccion}</span>
                        </p>
                      )}
                    </div>

                    <span
                      aria-hidden="true"
                      className="flex size-7 shrink-0 items-center justify-center rounded-full border border-border bg-muted/60 text-muted-foreground transition-colors duration-200 group-hover:border-foreground group-hover:bg-foreground group-hover:text-background"
                    >
                      <ArrowUpRight className="size-3.5" />
                    </span>
                  </div>

                  <div className="grid grid-cols-4 gap-1 border-t border-border/60 pt-2.5">
                    <button
                      type="button"
                      onClick={() => handleVenueAction("OPEN_VENUE_DETAILS", venue.id)}
                      className="relative z-10 inline-flex items-center justify-center gap-1 rounded-lg px-1.5 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <Info className="size-3 shrink-0" />
                      <span>Detalles</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleVenueAction("OPEN_MAP", venue.id)}
                      className="relative z-10 inline-flex items-center justify-center gap-1 rounded-lg px-1.5 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <MapPin className="size-3 shrink-0" />
                      <span>Mapa</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleVenueAction("OPEN_PACKAGES", venue.id)}
                      className="relative z-10 inline-flex items-center justify-center gap-1 rounded-lg px-1.5 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <Package className="size-3 shrink-0" />
                      <span>Paquetes</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleVenueAction("OPEN_GALLERY", venue.id)}
                      className="relative z-10 inline-flex items-center justify-center gap-1 rounded-lg px-1.5 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <Images className="size-3 shrink-0" />
                      <span>Fotos</span>
                    </button>
                  </div>
                </div>
              </article>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
