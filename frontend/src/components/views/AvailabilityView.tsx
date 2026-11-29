import { Building2, CalendarCheck2, CalendarX2, Clock, Moon, Sun, Sunrise } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type {
  AvailabilityBlock,
  AvailabilityDay,
  AvailabilityTablePayload,
} from "@/types/events";

interface AvailabilityViewProps {
  payload?: Partial<AvailabilityTablePayload>;
}

function formatDateParts(isoDate: string): { weekday: string; dayMonth: string } {
  const parsed = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) {
    return { weekday: "", dayMonth: isoDate };
  }
  return {
    weekday: parsed.toLocaleDateString("es-BO", { weekday: "long" }),
    dayMonth: parsed.toLocaleDateString("es-BO", { day: "numeric", month: "short", year: "numeric" }),
  };
}

function ShiftIcon({ turno }: { turno: string }) {
  const norm = turno.toLowerCase();
  if (norm.includes("mañana")) return <Sunrise className="size-3.5" />;
  if (norm.includes("tarde")) return <Sun className="size-3.5" />;
  return <Moon className="size-3.5" />;
}

function ShiftPod({ block, label }: { block?: AvailabilityBlock; label: string }) {
  if (!block) {
    return (
      <div className="flex flex-col justify-between rounded-lg border border-border bg-muted/30 p-3 opacity-60">
        <span className="text-xs font-medium text-muted-foreground">{label}</span>
        <span className="mt-2 text-xs text-muted-foreground">Sin horario</span>
      </div>
    );
  }

  const isFree = block.estado === "libre";
  return (
    <div
      className={`flex flex-col justify-between rounded-lg border p-3 transition ${
        isFree
          ? "border-emerald-500/35 bg-emerald-500/10"
          : "border-border bg-muted/40 opacity-75"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground">
          <ShiftIcon turno={block.turno} />
          {label}
        </span>
        <Badge
          variant={isFree ? "default" : "secondary"}
          className={isFree ? "bg-emerald-600 text-white" : undefined}
        >
          {isFree ? "Libre" : "Ocupado"}
        </Badge>
      </div>

      <div className="mt-2.5 flex items-center gap-1.5 text-xs text-muted-foreground">
        <Clock className="size-3" />
        <span>
          {block.hora_inicio} – {block.hora_fin}
        </span>
      </div>
    </div>
  );
}

export function AvailabilityView({ payload }: AvailabilityViewProps) {
  const days: AvailabilityDay[] = Array.isArray(payload?.days) ? payload.days : [];
  const venue = payload?.venue ?? null;
  const dateFrom = payload?.date_from || "";
  const dateTo = payload?.date_to || "";

  const totalFreeSlots = days.reduce(
    (acc, day) => acc + day.bloques.filter((b) => b.estado === "libre").length,
    0
  );

  if (days.length === 0) {
    return (
      <Card className="border-dashed py-12 text-center">
        <CardContent className="flex flex-col items-center justify-center">
          <CalendarX2 className="mb-3 size-10 text-muted-foreground" />
          <p className="text-sm font-medium text-foreground">
            Sin registros de disponibilidad en el rango solicitado.
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Prueba preguntando por otra fecha o rango de días.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <Card size="sm">
        <CardContent className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <Badge variant="secondary">
              <CalendarCheck2 className="size-3" />
              {venue ? venue.nombre : "Todos los salones"}
            </Badge>
            {dateFrom && dateTo && (
              <span className="text-muted-foreground">
                {dateFrom} → {dateTo}
              </span>
            )}
          </div>

          <div className="flex items-center gap-3 text-xs">
            <Badge variant="outline" className="border-emerald-500/40 text-emerald-400">
              {totalFreeSlots} turnos libres
            </Badge>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {days.map((day) => {
          const { weekday, dayMonth } = formatDateParts(day.fecha);
          const findBlock = (turno: string) =>
            day.bloques.find((b) => b.turno.toLowerCase() === turno);
          const freeCount = day.bloques.filter((b) => b.estado === "libre").length;

          return (
            <Card key={`${day.venue_id}-${day.fecha}`}>
              <CardHeader>
                <CardDescription className="capitalize">{weekday}</CardDescription>
                <CardTitle>{dayMonth}</CardTitle>
                <CardAction className="flex items-center gap-2">
                  <Badge variant="outline">
                    <Building2 className="size-3" />
                    {day.venue_nombre}
                  </Badge>
                  <Badge variant={freeCount > 0 ? "secondary" : "outline"}>
                    {freeCount}/3 libres
                  </Badge>
                </CardAction>
              </CardHeader>

              <CardContent className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <ShiftPod block={findBlock("mañana")} label="Mañana" />
                <ShiftPod block={findBlock("tarde")} label="Tarde" />
                <ShiftPod block={findBlock("noche")} label="Noche" />
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
