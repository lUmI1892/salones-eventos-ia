import type {
  PackageItem,
  PackagePricingCondition,
  Photo,
  Venue,
} from "@/types/events";

export interface BenefitEntry {
  text: string;
  kind: "included" | "choice" | "optional";
  detail?: string;
}

export interface BenefitGroup {
  key: string;
  label: string;
  entries: BenefitEntry[];
}

export function buildBenefitGroups(pkg: PackageItem): BenefitGroup[] {
  const sections = pkg.sections;
  if (!sections) {
    if (pkg.items_incluidos.length === 0) return [];
    return [
      {
        key: "GENERAL",
        label: "Beneficios incluidos",
        entries: pkg.items_incluidos.map((text) => ({ text, kind: "included" })),
      },
    ];
  }

  const groupMap = new Map<string, BenefitGroup>();
  const ensureGroup = (key: string, label: string): BenefitGroup => {
    const existing = groupMap.get(key);
    if (existing) return existing;
    const created: BenefitGroup = { key, label, entries: [] };
    groupMap.set(key, created);
    return created;
  };

  for (const inc of sections.inclusions ?? []) {
    if (!inc.items || inc.items.length === 0) continue;
    const grp = ensureGroup(inc.category, inc.label);
    for (const item of inc.items) {
      grp.entries.push({ text: item, kind: "included" });
    }
  }

  for (const itemSec of sections.items ?? []) {
    const hasFixed = (itemSec.fixed?.length ?? 0) > 0;
    const hasChoices = (itemSec.choices?.length ?? 0) > 0;
    if (!hasFixed && !hasChoices) continue;
    const grp = ensureGroup(itemSec.category, itemSec.label);
    for (const fixed of itemSec.fixed ?? []) {
      grp.entries.push({ text: fixed, kind: "included" });
    }
    for (const choice of itemSec.choices ?? []) {
      const opts = (choice.options ?? []).join(" · ");
      grp.entries.push({
        text: `${choice.title} (${choice.selectionLabel})`,
        kind: "choice",
        detail: opts,
      });
    }
  }

  const includedAddons = sections.addons?.included ?? [];
  const optionalAddons = sections.addons?.optional ?? [];
  if (includedAddons.length > 0 || optionalAddons.length > 0) {
    const grp = ensureGroup("ADDONS", "Adicionales");
    for (const a of includedAddons) {
      grp.entries.push({ text: `${a} (Incluido)`, kind: "included" });
    }
    for (const a of optionalAddons) {
      grp.entries.push({ text: `${a} (Opcional extra)`, kind: "optional" });
    }
  }

  const groups = Array.from(groupMap.values()).filter((g) => g.entries.length > 0);
  if (groups.length === 0 && pkg.items_incluidos.length > 0) {
    return [
      {
        key: "GENERAL",
        label: "Beneficios incluidos",
        entries: pkg.items_incluidos.map((text) => ({ text, kind: "included" })),
      },
    ];
  }
  return groups;
}

export function resolvePricingTiers(pkg: PackageItem): PackagePricingCondition[] {
  if (pkg.pricing_tiers && pkg.pricing_tiers.length > 0) {
    return pkg.pricing_tiers;
  }
  const allTiers = pkg.sections?.pricingTiers ?? [];
  if (allTiers.length === 0) return [];
  const venueMatch = pkg.venue_nombre
    ? allTiers.find(
        (t) => t.venue.toLowerCase() === pkg.venue_nombre?.toLowerCase()
      )
    : undefined;
  return (venueMatch ?? allTiers[0])?.conditions ?? [];
}

export function estimateTotalForGuests(
  pkg: PackageItem,
  tiers: PackagePricingCondition[],
  guests: number,
  quotedGuests: number
): { total: number; perPerson: number } {
  if (quotedGuests > 0 && guests === quotedGuests && pkg.precio_calculado > 0) {
    const perPerson =
      pkg.precio_por_persona && pkg.precio_por_persona > 0
        ? pkg.precio_por_persona
        : guests > 0
          ? Math.round(pkg.precio_calculado / guests)
          : 0;
    return { total: pkg.precio_calculado, perPerson };
  }

  const matchingTiers = tiers.filter(
    (t) => guests >= t.minGuests && guests <= t.maxGuests
  );
  const pool = matchingTiers.length > 0 ? matchingTiers : tiers;

  if (pool.length > 0) {
    const perPerson =
      quotedGuests > 0 &&
      pkg.precio_por_persona &&
      pool.some((t) => t.pricePerPerson === pkg.precio_por_persona)
        ? pkg.precio_por_persona
        : Math.min(...pool.map((t) => t.pricePerPerson));
    return { total: Math.round(perPerson * guests), perPerson };
  }

  const fallbackPerPerson =
    pkg.precio_por_persona && pkg.precio_por_persona > 0
      ? pkg.precio_por_persona
      : quotedGuests > 0
        ? Math.round(pkg.precio_calculado / quotedGuests)
        : 0;
  return {
    total: Math.round(fallbackPerPerson * guests),
    perPerson: fallbackPerPerson,
  };
}

export function buildVenueSlides(venue: Venue | null, pkg: PackageItem): Photo[] {
  if (!venue) return [];
  const urls =
    venue.photos_urls && venue.photos_urls.length > 0
      ? venue.photos_urls
      : venue.foto_portada
        ? [venue.foto_portada]
        : [];
  return urls.map((url, idx) => ({
    titulo: `${venue.nombre} • ${pkg.nombre} (${idx + 1})`,
    categoria: "salon",
    url_imagen: url,
    venue_id: venue.id,
  }));
}
