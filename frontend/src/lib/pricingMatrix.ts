import type { PackagePricingCondition } from "@/types/events";

const WEEK_ORDER = [
  "lunes",
  "martes",
  "miercoles",
  "jueves",
  "viernes",
  "sabado",
  "domingo",
] as const;

const DAY_LABELS: Record<string, string> = {
  lunes: "Lunes",
  martes: "Martes",
  miercoles: "Miércoles",
  jueves: "Jueves",
  viernes: "Viernes",
  sabado: "Sábado",
  domingo: "Domingo",
};

function normalizeDayKey(day: string): string {
  return day
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function formatDaysHeader(days?: string[]): string {
  if (!days || days.length === 0 || days.length >= 7) {
    return "Todos los días";
  }

  const uniqueNorm = Array.from(new Set(days.map(normalizeDayKey))).sort(
    (a, b) => {
      const ia = WEEK_ORDER.indexOf(a as (typeof WEEK_ORDER)[number]);
      const ib = WEEK_ORDER.indexOf(b as (typeof WEEK_ORDER)[number]);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    }
  );

  const labels = uniqueNorm.map((d) => DAY_LABELS[d] ?? d);
  if (labels.length === 1) return labels[0];
  if (labels.length === 2) return `${labels[0]} y ${labels[1]}`;

  const indices = uniqueNorm.map((d) =>
    WEEK_ORDER.indexOf(d as (typeof WEEK_ORDER)[number])
  );
  const isContiguous =
    indices.every((idx) => idx !== -1) &&
    indices.every((idx, i) => i === 0 || idx === indices[i - 1] + 1);

  if (isContiguous) {
    return `${labels[0]} a ${labels[labels.length - 1]}`;
  }

  return `${labels.slice(0, -1).join(", ")} y ${labels[labels.length - 1]}`;
}

export interface PricingMatrix {
  columns: { key: string; label: string; maxPrice: number }[];
  rows: {
    key: string;
    label: string;
    minGuests: number;
    maxGuests: number;
    prices: Record<string, number>;
  }[];
}

export function buildPricingMatrix(
  tiers?: PackagePricingCondition[]
): PricingMatrix {
  if (!tiers || tiers.length === 0) {
    return { columns: [], rows: [] };
  }

  const colMap = new Map<string, { key: string; label: string; maxPrice: number }>();
  const rowMap = new Map<
    string,
    {
      key: string;
      label: string;
      minGuests: number;
      maxGuests: number;
      prices: Record<string, number>;
    }
  >();

  for (const tier of tiers) {
    const normDays =
      !tier.days || tier.days.length === 0 || tier.days.length >= 7
        ? ["todos"]
        : Array.from(new Set(tier.days.map(normalizeDayKey))).sort();
    const colKey = normDays.join("|");
    const colLabel = formatDaysHeader(tier.days);

    const existingCol = colMap.get(colKey);
    if (!existingCol) {
      colMap.set(colKey, {
        key: colKey,
        label: colLabel,
        maxPrice: tier.pricePerPerson,
      });
    } else if (tier.pricePerPerson > existingCol.maxPrice) {
      existingCol.maxPrice = tier.pricePerPerson;
    }

    const rowKey = `${tier.minGuests}-${tier.maxGuests}`;
    const rawGuests = tier.guests?.trim();
    const rowLabel = rawGuests
      ? rawGuests.replace(/\s*[-–]\s*/, " a ")
      : `${tier.minGuests} a ${tier.maxGuests}`;

    let existingRow = rowMap.get(rowKey);
    if (!existingRow) {
      existingRow = {
        key: rowKey,
        label: rowLabel,
        minGuests: tier.minGuests,
        maxGuests: tier.maxGuests,
        prices: {},
      };
      rowMap.set(rowKey, existingRow);
    }
    existingRow.prices[colKey] = tier.pricePerPerson;
  }

  const columns = Array.from(colMap.values()).sort(
    (a, b) => b.maxPrice - a.maxPrice
  );
  const rows = Array.from(rowMap.values()).sort(
    (a, b) => a.minGuests - b.minGuests || a.maxGuests - b.maxGuests
  );

  return { columns, rows };
}
