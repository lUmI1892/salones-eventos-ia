import L from "leaflet";
import { Clock, LocateFixed, MapPin, Navigation } from "lucide-react";
import { useEffect, useState } from "react";
import { MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { createSalonMarkerIcon, hasValidCoords } from "@/lib/mapMarker";
import { wsClient } from "@/services/websocket";
import { useAppStore } from "@/store/useAppStore";
import type { LocationMapPayload, Venue } from "@/types/events";

interface LocationMapViewProps {
  payload?: Partial<LocationMapPayload>;
}

function FitBounds({
  locations,
  resetSignal,
}: {
  locations: Venue[];
  resetSignal: number;
}) {
  const map = useMap();

  useEffect(() => {
    const timer = window.setTimeout(() => {
      map.invalidateSize();
    }, 250);

    if (locations.length === 0) {
      return () => window.clearTimeout(timer);
    }
    if (locations.length === 1) {
      map.setView([locations[0].lat, locations[0].lng], 15);
      return () => window.clearTimeout(timer);
    }
    const bounds = L.latLngBounds(
      locations.map((loc) => [loc.lat, loc.lng] as [number, number])
    );
    map.fitBounds(bounds, { padding: [44, 44] });
    return () => window.clearTimeout(timer);
  }, [locations, map, resetSignal]);

  return null;
}

function FlyToFocused({ focused }: { focused: Venue | null }) {
  const map = useMap();

  useEffect(() => {
    if (!focused || !hasValidCoords(focused)) return;
    map.flyTo([focused.lat, focused.lng], 16, { duration: 0.7 });
  }, [focused, map]);

  return null;
}

export function LocationMapView({ payload }: LocationMapViewProps) {
  const theme = useAppStore((s) => s.theme);
  const isDark = theme === "dark";

  const locations: Venue[] = Array.isArray(payload?.locations)
    ? payload.locations
    : [];
  const mappableLocations = locations.filter(hasValidCoords);

  const [focusedId, setFocusedId] = useState<string | number | null>(null);
  const [resetSignal, setResetSignal] = useState(0);

  useEffect(() => {
    setFocusedId(null);
  }, [locations]);

  const focusedVenue =
    focusedId !== null
      ? mappableLocations.find((loc) => loc.id === focusedId) ?? null
      : null;

  const handleShowAllVenues = () => {
    setFocusedId(null);
    setResetSignal((n) => n + 1);
    if (locations.length <= 1) {
      wsClient.send({ type: "UI_USER_ACTION", action: "OPEN_MAP" });
    }
  };

  if (locations.length === 0) {
    return (
      <Card className="border-dashed py-12 text-center">
        <CardContent className="flex flex-col items-center justify-center">
          <MapPin className="mb-3 size-9 text-muted-foreground" />
          <p className="text-sm font-medium text-foreground">
            No hay ubicaciones cargadas para mostrar en el mapa.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Badge variant="secondary" className="tabular-nums">
            <MapPin className="size-3" />
            {mappableLocations.length}{" "}
            {mappableLocations.length === 1
              ? "local en el mapa"
              : "locales en el mapa"}
          </Badge>
          {mappableLocations.length > 1 && (
            <span className="text-xs text-muted-foreground">
              Haz clic en un salón para centrar el mapa en su ubicación
            </span>
          )}
        </div>

        {(locations.length === 1 || focusedId !== null) && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleShowAllVenues}
          >
            <LocateFixed className="size-3.5" />
            Ver todos los salones
          </Button>
        )}
      </div>

      {mappableLocations.length > 0 ? (
        <Card className="h-[420px] w-full overflow-hidden p-0">
          <MapContainer
            key={mappableLocations.map((loc) => loc.id).join("-")}
            center={[mappableLocations[0].lat, mappableLocations[0].lng]}
            zoom={15}
            scrollWheelZoom
            className="z-0 h-full w-full"
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            <FitBounds locations={mappableLocations} resetSignal={resetSignal} />
            <FlyToFocused focused={focusedVenue} />
            {mappableLocations.map((loc) => {
              const isFocused = focusedId === loc.id;
              return (
                <Marker
                  key={`${loc.id}-${isFocused}-${isDark}`}
                  position={[loc.lat, loc.lng]}
                  icon={createSalonMarkerIcon(loc.nombre, isFocused, isDark)}
                  eventHandlers={{
                    click: () => setFocusedId(loc.id),
                  }}
                >
                  <Popup>
                    <div className="space-y-1">
                      <p className="font-semibold">{loc.nombre}</p>
                      <p className="text-xs opacity-75">{loc.sucursal}</p>
                      <p className="text-xs">{loc.direccion}</p>
                    </div>
                  </Popup>
                </Marker>
              );
            })}
          </MapContainer>
        </Card>
      ) : (
        <Card className="border-dashed py-8 text-center">
          <CardContent className="flex flex-col items-center justify-center">
            <MapPin className="mb-2 size-8 text-muted-foreground" />
            <p className="text-sm font-medium text-foreground">
              Este local no tiene coordenadas geográficas registradas todavía.
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Puedes consultar la dirección exacta en la ficha inferior.
            </p>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {locations.map((loc) => {
          const isFocused = focusedId === loc.id;
          const canFocus = hasValidCoords(loc);
          return (
            <Card
              key={loc.id}
              className={
                isFocused
                  ? "border-primary ring-1 ring-primary/30 transition-all"
                  : "transition-all hover:border-foreground/25"
              }
            >
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-sm sm:text-base">{loc.nombre}</CardTitle>
                  <Badge variant="secondary">{loc.sucursal}</Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-2.5 text-xs text-muted-foreground">
                <p className="flex items-start gap-2 text-card-foreground">
                  <MapPin className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                  <span>{loc.direccion}</span>
                </p>
                {loc.horario_atencion && (
                  <p className="flex items-center gap-2">
                    <Clock className="size-3.5 shrink-0" />
                    <span>{loc.horario_atencion}</span>
                  </p>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  {canFocus && mappableLocations.length > 1 && (
                    <Button
                      type="button"
                      variant={isFocused ? "default" : "outline"}
                      size="sm"
                      onClick={() => setFocusedId(loc.id)}
                    >
                      <LocateFixed className="size-3.5" />
                      Ubicar en mapa
                    </Button>
                  )}
                  <a
                    href={
                      canFocus
                        ? `https://www.google.com/maps/search/?api=1&query=${loc.lat},${loc.lng}`
                        : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(loc.direccion || loc.nombre)}`
                    }
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 font-medium text-foreground underline-offset-4 hover:underline"
                  >
                    <Navigation className="size-3.5" />
                    Abrir en Google Maps
                  </a>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
