import {
  CheckCircle2,
  Clock,
  Images,
  MapPin,
  Maximize2,
  Navigation,
  Package,
  Users,
} from "lucide-react";
import { useEffect, useState } from "react";
import { MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { CircularCarousel3D } from "@/components/ui/CircularCarousel3D";
import { getCurrencyFormatter } from "@/lib/formatters";
import { createSalonMarkerIcon, hasValidCoords } from "@/lib/mapMarker";
import { wsClient } from "@/services/websocket";
import { useAppStore } from "@/store/useAppStore";
import type { VenueAndPackagePayload } from "@/types/events";

interface VenueAndPackageViewProps {
  payload?: Partial<VenueAndPackagePayload>;
}

function MiniMapSync({ lat, lng }: { lat: number; lng: number }) {
  const map = useMap();

  useEffect(() => {
    const timer = window.setTimeout(() => {
      map.invalidateSize();
      map.setView([lat, lng], 15);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [lat, lng, map]);

  return null;
}

export function VenueAndPackageView({ payload }: VenueAndPackageViewProps) {
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);
  const theme = useAppStore((s) => s.theme);
  const isDark = theme === "dark";

  const venue = payload?.venue;
  const pkg = payload?.package ?? null;
  const photos = Array.isArray(payload?.photos) ? payload.photos : [];

  if (!venue) {
    return (
      <Card className="border-dashed py-10 text-center">
        <CardContent className="text-sm text-muted-foreground">
          No hay información de salón disponible para mostrar.
        </CardContent>
      </Card>
    );
  }

  const gallerySlides =
    photos.length > 0
      ? photos
      : [
          {
            titulo: venue.nombre,
            categoria: "salon",
            url_imagen: venue.foto_portada,
            venue_id: venue.id,
          },
        ];

  const currency = pkg?.moneda || "BOB";
  const priceFormatter = getCurrencyFormatter(currency);

  const handleOpenGallery = () => {
    wsClient.send({
      type: "UI_USER_ACTION",
      action: "OPEN_GALLERY",
      salon_id: venue.id,
      category: "salon",
    });
  };

  const handleOpenMap = () => {
    wsClient.send({
      type: "UI_USER_ACTION",
      action: "OPEN_MAP",
      salon_id: venue.id,
    });
  };

  const handleOpenPackages = () => {
    wsClient.send({
      type: "UI_USER_ACTION",
      action: "OPEN_PACKAGES",
      salon_id: venue.id,
    });
  };

  const allItems = pkg?.items_incluidos ?? [];
  const canMap = hasValidCoords(venue);

  return (
    <div className="mx-auto grid w-full max-w-7xl grid-cols-1 items-stretch gap-3.5 xl:grid-cols-12">

      <div className="flex flex-col xl:col-span-7">
        <Card className="flex flex-1 flex-col justify-center overflow-clip border-border/80 py-2 shadow-sm">
          <CircularCarousel3D
            photos={gallerySlides}
            activeIndex={activePhotoIndex}
            onActiveIndexChange={setActivePhotoIndex}
            stageClassName="h-[240px] sm:h-[260px] lg:h-[280px]"
          />
        </Card>
      </div>

      <div className="flex flex-col xl:col-span-5">
        <Card className="relative flex flex-1 flex-col overflow-hidden border-border/80 p-0 shadow-sm">
          {canMap ? (
            <div className="relative h-[280px] w-full flex-1 lg:h-full lg:min-h-[280px]">
              <MapContainer
                key={`${venue.id}-${venue.lat}-${venue.lng}`}
                center={[venue.lat, venue.lng]}
                zoom={15}
                scrollWheelZoom={false}
                className="z-0 h-full w-full"
              >
                <TileLayer
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                <MiniMapSync lat={venue.lat} lng={venue.lng} />
                <Marker
                  key={`${venue.id}-${isDark}`}
                  position={[venue.lat, venue.lng]}
                  icon={createSalonMarkerIcon(venue.nombre, true, isDark)}
                >
                  <Popup>
                    <div className="space-y-1">
                      <p className="font-semibold">{venue.nombre}</p>
                      <p className="text-xs opacity-75">{venue.sucursal}</p>
                      <p className="text-xs">{venue.direccion}</p>
                    </div>
                  </Popup>
                </Marker>
              </MapContainer>

              <div className="pointer-events-none absolute inset-x-3 bottom-3 z-[400] flex items-center justify-between gap-2">
                <span className="pointer-events-auto truncate rounded-full border border-border/80 bg-card/90 px-3 py-1 text-[11px] font-medium text-foreground shadow-sm backdrop-blur-md">
                  <MapPin className="mr-1 inline-block size-3 text-primary" />
                  {venue.direccion}
                </span>
                <Button
                  type="button"
                  size="xs"
                  variant="secondary"
                  onClick={handleOpenMap}
                  className="pointer-events-auto shrink-0 border border-border/80 bg-card/90 shadow-sm backdrop-blur-md"
                >
                  <Maximize2 className="size-3" />
                  Ampliar
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
              <MapPin className="size-8 text-muted-foreground" />
              <div className="space-y-1">
                <p className="text-sm font-medium text-foreground">{venue.nombre}</p>
                <p className="text-xs text-muted-foreground">{venue.direccion}</p>
              </div>
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(venue.direccion || venue.nombre)}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-primary underline-offset-4 hover:underline"
              >
                <Navigation className="size-3.5" />
                Abrir en Google Maps
              </a>
            </div>
          )}
        </Card>
      </div>

      <Card size="sm" className="border-border/80 shadow-sm xl:col-span-12">
        <CardContent className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {venue.default_booking_fee ? (
              <div className="rounded-lg border border-border/80 bg-muted/45 px-3 py-2">
                <p className="text-[11px] font-medium text-muted-foreground">
                  Anticipo base
                </p>
                <p className="text-base font-bold tabular-nums text-foreground">
                  {priceFormatter.format(venue.default_booking_fee)}
                </p>
              </div>
            ) : null}

            {venue.default_security_deposit ? (
              <div className="rounded-lg border border-border/80 bg-muted/45 px-3 py-2">
                <p className="text-[11px] font-medium text-muted-foreground">
                  Garantía
                </p>
                <p className="text-base font-bold tabular-nums text-foreground">
                  {priceFormatter.format(venue.default_security_deposit)}
                </p>
              </div>
            ) : null}

            {venue.extra_hour_rate ? (
              <div className="rounded-lg border border-border/80 bg-muted/45 px-3 py-2">
                <p className="text-[11px] font-medium text-muted-foreground">
                  Hora extra
                </p>
                <p className="text-base font-bold tabular-nums text-foreground">
                  {priceFormatter.format(venue.extra_hour_rate)}
                </p>
              </div>
            ) : null}

            <div className="rounded-lg border border-border/60 bg-background/60 px-3 py-2">
              <p className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                <Users className="size-3" />
                Capacidad
              </p>
              <p className="text-sm font-semibold tabular-nums text-foreground">
                {venue.capacidad_min}–{venue.capacidad_max} personas
              </p>
            </div>

            <div className="rounded-lg border border-border/60 bg-background/60 px-3 py-2">
              <p className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                <Clock className="size-3" />
                Horario
              </p>
              <p className="truncate text-sm font-semibold text-foreground">
                {venue.horario_atencion || (pkg ? `${pkg.horas} horas` : "Consultar")}
              </p>
            </div>

            <div className="rounded-lg border border-border/60 bg-background/60 px-3 py-2">
              <p className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                <MapPin className="size-3" />
                Ubicación
              </p>
              <p
                className="truncate text-sm font-semibold text-foreground"
                title={venue.direccion}
              >
                {venue.direccion}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-2">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <Badge variant="secondary">{venue.sucursal}</Badge>
              {venue.free_corkage && (
                <Badge variant="outline">Descorche libre</Badge>
              )}
              {pkg && (
                <Badge variant="outline" className="tabular-nums">
                  {pkg.horas} horas de evento
                </Badge>
              )}
              {venue.descripcion_corta && (
                <span className="truncate text-xs text-muted-foreground">
                  {venue.descripcion_corta}
                </span>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleOpenPackages}
              >
                <Package className="size-3.5" />
                Ver paquetes
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleOpenGallery}
              >
                <Images className="size-3.5" />
                Ver galería del local
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {pkg && allItems.length > 0 && (
        <Card size="sm" className="border-border/80 shadow-sm xl:col-span-12">
          <CardContent className="space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Servicios incluidos en el paquete ({allItems.length})
            </p>
            <ul className="grid grid-cols-1 gap-x-5 gap-y-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {allItems.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-2 text-sm leading-snug text-card-foreground"
                >
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-500" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
