import {
  Building2,
  CheckCircle2,
  CircleDollarSign,
  Clock,
  Images,
  MapPin,
  Users,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { CircularCarousel3D } from "@/components/ui/CircularCarousel3D";
import {
  buildBenefitGroups,
  buildVenueSlides,
  estimateTotalForGuests,
  resolvePricingTiers,
} from "@/components/views/packages/packageHelpers";
import { getCurrencyFormatter } from "@/lib/formatters";
import { buildPricingMatrix } from "@/lib/pricingMatrix";
import { wsClient } from "@/services/websocket";
import type { PackageItem, Venue } from "@/types/events";

interface PackageDetailStageProps {
  pkg: PackageItem;
  venue: Venue | null;
  simulatedGuests: number;
  quotedGuests: number;
  isBestValue: boolean;
}

export function PackageDetailStage({
  pkg,
  venue,
  simulatedGuests,
  quotedGuests,
  isBestValue,
}: PackageDetailStageProps) {
  const [activeCategory, setActiveCategory] = useState<string>("ALL");
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);

  useEffect(() => {
    setActiveCategory("ALL");
  }, [pkg.id, pkg.venue_id]);

  const tiers = useMemo(() => resolvePricingTiers(pkg), [pkg]);
  const matrix = useMemo(() => buildPricingMatrix(tiers), [tiers]);
  const benefitGroups = useMemo(() => buildBenefitGroups(pkg), [pkg]);
  const totalBenefitsCount = useMemo(
    () => benefitGroups.reduce((acc, g) => acc + g.entries.length, 0),
    [benefitGroups]
  );

  const visibleGroups =
    activeCategory === "ALL"
      ? benefitGroups
      : benefitGroups.filter((g) => g.key === activeCategory);

  const currency = pkg.moneda || tiers[0]?.currency || "BOB";
  const formatter = getCurrencyFormatter(currency);

  const { total, perPerson } = estimateTotalForGuests(
    pkg,
    tiers,
    simulatedGuests,
    quotedGuests
  );

  const slides = useMemo(() => buildVenueSlides(venue, pkg), [venue, pkg]);
  const targetVenueId = venue?.id ?? pkg.venue_id;
  const bookingFee =
    pkg.payment_terms?.requiredBookingFee ?? venue?.default_booking_fee;
  const securityDeposit =
    pkg.payment_terms?.securityDepositAmount ?? venue?.default_security_deposit;
  const extraHourRate = venue?.extra_hour_rate;

  return (
    <div className="grid grid-cols-1 items-stretch gap-3.5 xl:grid-cols-12">
      <div className="flex flex-col xl:col-span-6">
        {slides.length > 0 ? (
          <Card className="flex flex-1 flex-col justify-center overflow-clip border-border/80 py-2 shadow-sm">
            <CircularCarousel3D
              photos={slides}
              activeIndex={activePhotoIndex}
              onActiveIndexChange={setActivePhotoIndex}
              stageClassName="h-[220px] sm:h-[240px] lg:h-[255px]"
            />
          </Card>
        ) : (
          <Card className="flex flex-1 flex-col justify-between border-border/80 shadow-sm">
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardDescription className="flex items-center gap-1.5 text-xs">
                  <Building2 className="size-3.5" />
                  {pkg.venue_nombre || "Paquete de evento"}
                </CardDescription>
                {isBestValue && (
                  <Badge variant="secondary" className="font-medium">
                    Mejor valor
                  </Badge>
                )}
              </div>
              <CardTitle className="text-lg font-semibold tracking-tight sm:text-xl">
                {pkg.nombre}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {pkg.descripcion ? (
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {pkg.descripcion}
                </p>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Paquete completo configurado para {pkg.personas_min} a {pkg.personas_max} invitados durante {pkg.horas} horas de evento.
                </p>
              )}
            </CardContent>
          </Card>
        )}
      </div>

      <div className="flex flex-col xl:col-span-6">
        <Card className="flex-1 border-primary/30 bg-card shadow-md ring-1 ring-primary/10">
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <CardDescription className="text-xs">
                Total estimado • {simulatedGuests} invitados
              </CardDescription>
              {isBestValue && (
                <Badge variant="secondary" className="h-5 text-[10px] font-medium">
                  Mejor valor
                </Badge>
              )}
            </div>
            <CardTitle className="text-base font-semibold tracking-tight sm:text-lg">
              {pkg.nombre}
            </CardTitle>
            <CardAction className="text-right">
              <p className="text-2xl font-bold tracking-tight tabular-nums text-foreground">
                {formatter.format(total)}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {perPerson > 0
                  ? `${formatter.format(perPerson)} / pers. • ${currency}`
                  : currency}
              </p>
            </CardAction>
          </CardHeader>

          <CardContent>
            {matrix.rows.length > 0 && matrix.columns.length > 0 ? (
              <div className="space-y-2.5 rounded-xl border-2 border-primary/25 bg-primary/[0.03] p-3.5 shadow-sm">
                <div className="flex items-center justify-between gap-2">
                  <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-foreground">
                    <CircleDollarSign className="size-4 text-primary" />
                    Tabla de precios por persona
                  </p>
                  <Badge variant="secondary" className="text-[11px] font-medium">
                    Base de costos ({currency})
                  </Badge>
                </div>
                <div className="overflow-x-auto rounded-lg border border-border bg-card shadow-xs">
                  <table className="w-full border-collapse text-center text-sm">
                    <thead className="border-b border-border bg-primary text-xs font-semibold text-primary-foreground">
                      <tr>
                        <th className="border-r border-primary-foreground/20 px-3 py-2.5 text-left whitespace-nowrap">
                          Cant. de Invitados
                        </th>
                        {matrix.columns.map((col, cIdx) => (
                          <th
                            key={col.key}
                            className={`px-3 py-2.5 whitespace-nowrap ${
                              cIdx < matrix.columns.length - 1
                                ? "border-r border-primary-foreground/20"
                                : ""
                            }`}
                          >
                            {col.label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/80">
                      {matrix.rows.map((row) => {
                        const isCurrentTier =
                          simulatedGuests >= row.minGuests &&
                          simulatedGuests <= row.maxGuests;
                        return (
                          <tr
                            key={row.key}
                            className={
                              isCurrentTier
                                ? "bg-primary/10 font-medium text-foreground"
                                : "text-card-foreground transition-colors hover:bg-muted/45"
                            }
                          >
                            <td className="border-r border-border/70 px-3 py-2.5 text-left font-medium whitespace-nowrap tabular-nums">
                              {row.label}
                            </td>
                            {matrix.columns.map((col, cIdx) => {
                              const val = row.prices[col.key];
                              return (
                                <td
                                  key={col.key}
                                  className={`px-3 py-2.5 whitespace-nowrap text-base font-bold tabular-nums text-primary ${
                                    cIdx < matrix.columns.length - 1
                                      ? "border-r border-border/70"
                                      : ""
                                  }`}
                                >
                                  {val !== undefined ? formatter.format(val) : "—"}
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                Tarifa calculada directamente para {simulatedGuests} invitados.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      <Card size="sm" className="border-border/80 shadow-sm xl:col-span-12">
        <CardContent className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {bookingFee ? (
              <div className="rounded-lg border border-border/80 bg-muted/45 px-3 py-2">
                <p className="text-[11px] font-medium text-muted-foreground">
                  Anticipo base
                </p>
                <p className="text-base font-bold tabular-nums text-foreground">
                  {formatter.format(bookingFee)}
                </p>
              </div>
            ) : null}

            {securityDeposit ? (
              <div className="rounded-lg border border-border/80 bg-muted/45 px-3 py-2">
                <p className="text-[11px] font-medium text-muted-foreground">
                  Garantía
                </p>
                <p className="text-base font-bold tabular-nums text-foreground">
                  {formatter.format(securityDeposit)}
                </p>
              </div>
            ) : null}

            {extraHourRate ? (
              <div className="rounded-lg border border-border/80 bg-muted/45 px-3 py-2">
                <p className="text-[11px] font-medium text-muted-foreground">
                  Hora extra
                </p>
                <p className="text-base font-bold tabular-nums text-foreground">
                  {formatter.format(extraHourRate)}
                </p>
              </div>
            ) : null}

            <div className="rounded-lg border border-border/60 bg-background/60 px-3 py-2">
              <p className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                <Users className="size-3" />
                Capacidad
              </p>
              <p className="text-sm font-semibold tabular-nums text-foreground">
                {pkg.personas_min}–{pkg.personas_max} personas
              </p>
            </div>

            <div className="rounded-lg border border-border/60 bg-background/60 px-3 py-2">
              <p className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                <Clock className="size-3" />
                Duración
              </p>
              <p className="truncate text-sm font-semibold text-foreground">
                {venue?.horario_atencion || `${pkg.horas} horas de evento`}
              </p>
            </div>

            <div className="rounded-lg border border-border/60 bg-background/60 px-3 py-2">
              <p className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                <MapPin className="size-3" />
                {venue ? "Ubicación" : "Salón"}
              </p>
              <p
                className="truncate text-sm font-semibold text-foreground"
                title={venue?.direccion || pkg.venue_nombre || ""}
              >
                {venue?.direccion || pkg.venue_nombre || "Consultar"}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-2">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              {(venue?.sucursal || pkg.venue_nombre) && (
                <Badge variant="secondary">
                  {venue?.sucursal || pkg.venue_nombre}
                </Badge>
              )}
              {pkg.included_waiters ? (
                <Badge variant="outline" className="tabular-nums">
                  {pkg.included_waiters} garzones incluidos
                </Badge>
              ) : null}
              <Badge variant="outline" className="tabular-nums">
                {pkg.horas} horas de evento
              </Badge>
              {pkg.descripcion && (
                <span className="truncate text-xs text-muted-foreground">
                  {pkg.descripcion}
                </span>
              )}
            </div>

            {targetVenueId && (
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    wsClient.send({
                      type: "UI_USER_ACTION",
                      action: "OPEN_MAP",
                      salon_id: targetVenueId,
                    })
                  }
                >
                  <MapPin className="size-3.5" />
                  Ver en mapa
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    wsClient.send({
                      type: "UI_USER_ACTION",
                      action: "OPEN_VENUE_DETAILS",
                      salon_id: targetVenueId,
                    })
                  }
                >
                  <Building2 className="size-3.5" />
                  Ver salón
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    wsClient.send({
                      type: "UI_USER_ACTION",
                      action: "OPEN_GALLERY",
                      salon_id: targetVenueId,
                      category: "salon",
                    })
                  }
                >
                  <Images className="size-3.5" />
                  Ver galería
                </Button>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      <Card size="sm" className="border-border/80 shadow-sm xl:col-span-12">
        <CardHeader className="pb-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Servicios incluidos en el paquete ({totalBenefitsCount})
              </CardTitle>
            </div>

            {benefitGroups.length > 1 && (
              <div className="flex flex-wrap gap-1.5">
                <Button
                  type="button"
                  size="xs"
                  variant={activeCategory === "ALL" ? "default" : "outline"}
                  onClick={() => setActiveCategory("ALL")}
                >
                  Todos ({totalBenefitsCount})
                </Button>
                {benefitGroups.map((grp) => (
                  <Button
                    key={grp.key}
                    type="button"
                    size="xs"
                    variant={activeCategory === grp.key ? "default" : "outline"}
                    onClick={() => setActiveCategory(grp.key)}
                  >
                    {grp.label} ({grp.entries.length})
                  </Button>
                ))}
              </div>
            )}
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {visibleGroups.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Este paquete no tiene detalles registrados en esta categoría.
            </p>
          ) : (
            visibleGroups.map((grp) => (
              <section
                key={grp.key}
                className="space-y-2 border-t border-border/70 pt-3 first:border-t-0 first:pt-0"
              >
                {benefitGroups.length > 1 && (
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      {grp.label}
                    </h4>
                    <Badge variant="outline" className="text-[10px] tabular-nums">
                      {grp.entries.length}
                    </Badge>
                  </div>
                )}

                <ul className="grid grid-cols-1 gap-x-5 gap-y-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {grp.entries.map((entry, eIdx) => (
                    <li
                      key={`${grp.key}-${eIdx}`}
                      className="flex items-start gap-2 text-sm leading-snug text-card-foreground"
                    >
                      <CheckCircle2
                        className={`mt-0.5 size-4 shrink-0 ${
                          entry.kind === "optional"
                            ? "text-muted-foreground"
                            : "text-emerald-500"
                        }`}
                      />
                      <div className="min-w-0">
                        <span>{entry.text}</span>
                        {entry.detail && (
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            Opciones: {entry.detail}
                          </p>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
