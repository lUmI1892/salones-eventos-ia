import { Building2, Minus, PackageSearch, Plus, Users } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PackageDetailStage } from "@/components/views/packages/PackageDetailStage";
import {
  estimateTotalForGuests,
  resolvePricingTiers,
} from "@/components/views/packages/packageHelpers";
import { formatCurrency } from "@/lib/formatters";
import { syncSelectedPackageUrl } from "@/lib/viewUrl";
import type {
  PackageItem,
  PackagesComparisonPayload,
  Venue,
} from "@/types/events";

interface PackagesTableViewProps {
  payload?: Partial<PackagesComparisonPayload>;
}

export function PackagesTableView({ payload }: PackagesTableViewProps) {
  const maxBudget = payload?.max_budget ?? null;
  const venue = payload?.venue ?? null;
  const rawPackages: PackageItem[] = Array.isArray(payload?.packages)
    ? payload.packages
    : [];

  const dedupedPackages = useMemo(() => {
    const seen = new Set<string>();
    const out: PackageItem[] = [];
    for (const p of rawPackages) {
      if (venue && String(p.venue_id) !== String(venue.id)) continue;
      const key = `${p.venue_id}::${p.id}::${p.nombre}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(p);
    }
    return out;
  }, [rawPackages, venue]);

  const venueOptions = useMemo(() => {
    const map = new Map<string, { id: string; nombre: string }>();
    for (const p of dedupedPackages) {
      const id = String(p.venue_id);
      if (!map.has(id)) {
        map.set(id, {
          id,
          nombre:
            (venue && String(venue.id) === id ? venue.nombre : p.venue_nombre) ||
            `Salón ${id}`,
        });
      }
    }
    return Array.from(map.values());
  }, [dedupedPackages, venue]);

  const [selectedVenueId, setSelectedVenueId] = useState<string>(
    () => (venue ? String(venue.id) : venueOptions[0]?.id ?? "")
  );

  useEffect(() => {
    if (venue) {
      setSelectedVenueId(String(venue.id));
    } else if (
      venueOptions.length > 0 &&
      !venueOptions.some((v) => v.id === selectedVenueId)
    ) {
      setSelectedVenueId(venueOptions[0].id);
    }
  }, [venue, venueOptions, selectedVenueId]);

  const packages = useMemo(() => {
    if (!selectedVenueId) return dedupedPackages;
    const filtered = dedupedPackages.filter(
      (p) => String(p.venue_id) === selectedVenueId
    );
    const seenNames = new Set<string>();
    return filtered.filter((p) => {
      const key = `${p.id}::${p.nombre.toLowerCase()}`;
      if (seenNames.has(key)) return false;
      seenNames.add(key);
      return true;
    });
  }, [dedupedPackages, selectedVenueId]);

  const activeVenueObj: Venue | null = useMemo(() => {
    if (venue) return venue;
    const match = venueOptions.find((v) => v.id === selectedVenueId);
    if (!match) return null;
    return {
      id: match.id,
      nombre: match.nombre,
      sucursal: "",
      capacidad_min: 0,
      capacidad_max: 0,
      direccion: "",
      lat: 0,
      lng: 0,
      foto_portada: "",
    };
  }, [venue, venueOptions, selectedVenueId]);

  const minCap =
    packages.length > 0
      ? Math.min(...packages.map((p) => p.personas_min || 50))
      : 30;
  const maxCap =
    packages.length > 0
      ? Math.max(...packages.map((p) => p.personas_max || 350))
      : 350;

  const quotedGuests =
    payload?.guests && payload.guests > 0 ? payload.guests : 0;

  const initialGuests =
    quotedGuests > 0
      ? quotedGuests
      : Math.min(maxCap, Math.max(minCap, 100));

  const [simulatedGuests, setSimulatedGuests] = useState(initialGuests);
  const [selectedIndex, setSelectedIndex] = useState(0);

  useEffect(() => {
    setSimulatedGuests(initialGuests);
  }, [initialGuests]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [packages.length, selectedVenueId]);

  const minTotal = useMemo(() => {
    if (packages.length === 0) return null;
    return Math.min(
      ...packages.map((pkg) => {
        const tiers = resolvePricingTiers(pkg);
        return estimateTotalForGuests(pkg, tiers, simulatedGuests, quotedGuests)
          .total;
      })
    );
  }, [packages, simulatedGuests, quotedGuests]);

  const defaultCurrency = packages[0]?.moneda || "BOB";
  const activePkg =
    packages[Math.min(selectedIndex, Math.max(0, packages.length - 1))];

  useEffect(() => {
    if (activePkg) {
      syncSelectedPackageUrl(activeVenueObj, activePkg, "replace");
    }
  }, [activeVenueObj, activePkg]);

  const activeIsBestValue = useMemo(() => {
    if (!activePkg || minTotal === null) return false;
    const tiers = resolvePricingTiers(activePkg);
    const est = estimateTotalForGuests(
      activePkg,
      tiers,
      simulatedGuests,
      quotedGuests
    ).total;
    return est === minTotal;
  }, [activePkg, minTotal, simulatedGuests, quotedGuests]);

  return (
    <div className="mx-auto w-full max-w-7xl space-y-3.5">
      <Card size="sm" className="border-border/80 shadow-sm">
        <CardContent className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <Badge variant="secondary" className="px-3 py-1 tabular-nums">
              <Users className="size-3.5" />
              Simulación para {simulatedGuests} invitados
            </Badge>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="icon-xs"
                variant="outline"
                aria-label="Restar 10 invitados"
                onClick={() =>
                  setSimulatedGuests((g) => Math.max(minCap, g - 10))
                }
              >
                <Minus className="size-3" />
              </Button>
              <input
                type="range"
                min={minCap}
                max={maxCap}
                step={5}
                value={Math.min(maxCap, Math.max(minCap, simulatedGuests))}
                onChange={(e) => setSimulatedGuests(Number(e.target.value))}
                aria-label="Cantidad de invitados a simular"
                className="h-1.5 w-32 cursor-pointer accent-primary sm:w-40"
              />
              <Button
                type="button"
                size="icon-xs"
                variant="outline"
                aria-label="Sumar 10 invitados"
                onClick={() =>
                  setSimulatedGuests((g) => Math.min(maxCap, g + 10))
                }
              >
                <Plus className="size-3" />
              </Button>
            </div>

            {venueOptions.length > 1 ? (
              <div
                className="flex flex-wrap items-center gap-1"
                role="tablist"
                aria-label="Seleccionar salón"
              >
                {venueOptions.map((v) => (
                  <Button
                    key={v.id}
                    type="button"
                    size="xs"
                    role="tab"
                    aria-selected={v.id === selectedVenueId}
                    variant={v.id === selectedVenueId ? "secondary" : "outline"}
                    onClick={() => setSelectedVenueId(v.id)}
                  >
                    <Building2 className="size-3" />
                    {v.nombre}
                  </Button>
                ))}
              </div>
            ) : activeVenueObj ? (
              <Badge variant="outline">
                <Building2 className="size-3.5" />
                {activeVenueObj.nombre}
              </Badge>
            ) : null}

            {maxBudget !== null && (
              <Badge variant="outline">
                Presupuesto máx: {formatCurrency(maxBudget, defaultCurrency)}
              </Badge>
            )}
          </div>

          {packages.length > 0 && (
            <div
              className="flex flex-wrap items-center gap-1.5"
              role="tablist"
              aria-label="Paquetes disponibles"
            >
              {packages.map((pkg, idx) => (
                <Button
                  key={`${pkg.id}-${pkg.venue_id}-${idx}`}
                  type="button"
                  size="xs"
                  role="tab"
                  aria-selected={idx === selectedIndex}
                  variant={idx === selectedIndex ? "default" : "outline"}
                  onClick={() => {
                    setSelectedIndex(idx);
                    syncSelectedPackageUrl(activeVenueObj, pkg, "push");
                  }}
                >
                  {pkg.nombre}
                </Button>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {!activePkg ? (
        <Card className="border-dashed py-12 text-center">
          <CardContent className="flex flex-col items-center justify-center">
            <PackageSearch className="mb-3 size-10 text-muted-foreground" />
            <p className="text-sm font-medium text-foreground">
              No hay paquetes que coincidan con esos criterios.
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Pídele por voz al asistente ajustar la cantidad de invitados o ampliar tu presupuesto.
            </p>
          </CardContent>
        </Card>
      ) : (
        <PackageDetailStage
          pkg={activePkg}
          venue={activeVenueObj}
          simulatedGuests={simulatedGuests}
          quotedGuests={quotedGuests}
          isBestValue={activeIsBestValue}
        />
      )}
    </div>
  );
}
