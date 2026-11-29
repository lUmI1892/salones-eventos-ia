import type { ViewName, ViewPayloads } from "@/types/events";

type AnyPayload = ViewPayloads[ViewName] | Record<string, unknown>;

export function slugify(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function extractPackageSegment(
  pkg?: { nombre?: string; id?: string | number } | null
): string | null {
  if (!pkg) return null;
  if (pkg.nombre && pkg.nombre.trim()) return slugify(pkg.nombre);
  if (pkg.id !== undefined && pkg.id !== null) return String(pkg.id);
  return null;
}

function extractVenueSegment(payload: AnyPayload): string | null {
  if (!payload || typeof payload !== "object") return null;
  const venue = (payload as { venue?: { slug?: string; nombre?: string; id?: string | number } }).venue;
  if (!venue) return null;
  if (venue.slug && venue.slug.trim()) return slugify(venue.slug);
  if (venue.nombre && venue.nombre.trim()) return slugify(venue.nombre);
  if (venue.id !== undefined && venue.id !== null) return String(venue.id);
  return null;
}

export function buildViewUrl(view: ViewName, payload: AnyPayload): string {
  const venueSegment = extractVenueSegment(payload);

  switch (view) {
    case "HOME_RACK":
      return "/";

    case "VENUE_AND_PACKAGE":
      return venueSegment ? `/salon/${venueSegment}` : "/salon";

    case "PHOTO_GALLERY": {
      const base = venueSegment ? `/galeria/${venueSegment}` : "/galeria";
      const category = (payload as { category?: string })?.category?.toLowerCase();
      if (category && category !== "salon" && category !== "todas") {
        return `${base}?categoria=${encodeURIComponent(category)}`;
      }
      return base;
    }

    case "PACKAGES_COMPARISON": {
      const base = venueSegment ? `/paquetes/${venueSegment}` : "/paquetes";
      const pkgs = (
        payload as { packages?: Array<{ nombre?: string; id?: string | number }> }
      )?.packages;
      const pkgSegment =
        Array.isArray(pkgs) && pkgs.length > 0
          ? extractPackageSegment(pkgs[0])
          : null;
      return pkgSegment ? `${base}/${pkgSegment}` : base;
    }

    case "AVAILABILITY_TABLE":
      return venueSegment ? `/disponibilidad/${venueSegment}` : "/disponibilidad";

    case "LOCATION_MAP":
      return venueSegment ? `/ubicacion/${venueSegment}` : "/ubicacion";

    default:
      return "/";
  }
}

export interface HistoryViewSnapshot {
  activeView: ViewName;
  viewTitle: string | null;
  viewPayload: AnyPayload;
}

export function syncBrowserUrl(
  view: ViewName,
  payload: AnyPayload,
  title: string | null,
  mode: "push" | "replace" = "push"
): void {
  if (typeof window === "undefined") return;

  const targetUrl = buildViewUrl(view, payload);
  const currentUrl = window.location.pathname + window.location.search;
  const snapshot: HistoryViewSnapshot = {
    activeView: view,
    viewTitle: title,
    viewPayload: payload,
  };

  if (title) {
    document.title = `${title} • Elianne`;
  } else {
    document.title = "Elianne • Concierge de Eventos";
  }

  if (targetUrl === currentUrl) {
    window.history.replaceState(snapshot, "", targetUrl);
    return;
  }

  if (mode === "replace") {
    window.history.replaceState(snapshot, "", targetUrl);
  } else {
    window.history.pushState(snapshot, "", targetUrl);
  }
}

export function syncSelectedPackageUrl(
  venue: { slug?: string; nombre?: string; id?: string | number } | null,
  pkg: { nombre?: string; id?: string | number } | null | undefined,
  mode: "push" | "replace" = "replace"
): void {
  if (typeof window === "undefined" || !pkg) return;

  const venueSeg = venue
    ? venue.slug?.trim()
      ? slugify(venue.slug)
      : venue.nombre?.trim()
        ? slugify(venue.nombre)
        : String(venue.id)
    : null;
  const pkgSeg = extractPackageSegment(pkg);
  const base = venueSeg ? `/paquetes/${venueSeg}` : "/paquetes";
  const targetUrl = pkgSeg ? `${base}/${pkgSeg}` : base;

  if (pkg.nombre) {
    document.title = `${pkg.nombre} • Elianne`;
  }

  const currentUrl = window.location.pathname + window.location.search;
  if (targetUrl === currentUrl) return;

  if (mode === "push") {
    window.history.pushState(window.history.state, "", targetUrl);
  } else {
    window.history.replaceState(window.history.state, "", targetUrl);
  }
}
