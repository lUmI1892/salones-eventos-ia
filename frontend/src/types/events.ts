export type ViewName =
  | "HOME_RACK"
  | "VENUE_AND_PACKAGE"
  | "PHOTO_GALLERY"
  | "PACKAGES_COMPARISON"
  | "AVAILABILITY_TABLE"
  | "LOCATION_MAP";

export type AgentStatus =
  | "idle"
  | "thinking"
  | "listening"
  | "searching"
  | "speaking";

export interface Venue {
  id: string | number;
  slug?: string;
  nombre: string;
  sucursal: string;
  capacidad_min: number;
  capacidad_max: number;
  direccion: string;
  lat: number;
  lng: number;
  foto_portada: string;
  photos_urls?: string[];
  horario_atencion?: string;
  descripcion_corta?: string;
  included_hours?: number;
  extra_hour_rate?: number;
  default_booking_fee?: number;
  default_security_deposit?: number;
  free_corkage?: boolean;
}

export interface PackageInclusionSection {
  category: string;
  label: string;
  items: string[];
}

export interface PackageChoiceGroup {
  title: string;
  selectionMode: string;
  selectionLabel: string;
  options: string[];
}

export interface PackageItemSection {
  category: string;
  label: string;
  fixed: string[];
  choices: PackageChoiceGroup[];
}

export interface PackagePricingCondition {
  minGuests: number;
  maxGuests: number;
  guests: string;
  days: string[];
  includesHolidays: boolean;
  pricePerPerson: number;
  currency: string;
}

export interface PackageVenuePricing {
  venue: string;
  conditions: PackagePricingCondition[];
}

export interface PackageSections {
  inclusions?: PackageInclusionSection[];
  items?: PackageItemSection[];
  addons?: { included: string[]; optional: string[] };
  pricingTiers?: PackageVenuePricing[];
}

export interface PackagePaymentTerms {
  requiredBookingFee?: number;
  remainingBalance?: number;
  balanceDueDate?: string;
  securityDepositAmount?: number;
}

export interface PackageItem {
  id: string | number;
  venue_id: string | number;
  venue_nombre?: string;
  nombre: string;
  descripcion?: string;
  precio_calculado: number;
  precio_por_persona?: number;
  moneda: "BOB" | "USD" | string;
  personas_min: number;
  personas_max: number;
  horas: number;
  included_waiters?: number;
  payment_terms?: PackagePaymentTerms;
  items_incluidos: string[];
  sections?: PackageSections;
  pricing_tiers?: PackagePricingCondition[];
}

export type PhotoCategory = "salon" | "materiales" | "decoracion" | "montaje";

export interface Photo {
  titulo: string;
  categoria: PhotoCategory | string;
  url_imagen: string;
  venue_id: string | number;
}

export interface AvailabilityBlock {
  turno: "mañana" | "tarde" | "noche" | string;
  hora_inicio: string;
  hora_fin: string;
  estado: "libre" | "ocupado" | string;
}

export interface AvailabilityDay {
  venue_id: string | number;
  venue_nombre: string;
  fecha: string;
  bloques: AvailabilityBlock[];
}

export interface HomeRackPayload {
  venues: Venue[];
}

export interface AvailabilityTablePayload {
  venue: Venue | null;
  date_from: string;
  date_to: string;
  days: AvailabilityDay[];
}

export interface PackagesComparisonPayload {
  guests: number;
  max_budget: number | null;
  venue: Venue | null;
  packages: PackageItem[];
}

export interface PhotoGalleryPayload {
  venue: Venue | null;
  category: string;
  photos: Photo[];
}

export interface VenueAndPackagePayload {
  venue: Venue;
  package: PackageItem | null;
  guests: number;
  photos: Photo[];
  highlights: string[];
}

export interface LocationMapPayload {
  sucursal: string | null;
  locations: Venue[];
}

export interface ViewPayloads {
  HOME_RACK: HomeRackPayload;
  AVAILABILITY_TABLE: AvailabilityTablePayload;
  PACKAGES_COMPARISON: PackagesComparisonPayload;
  PHOTO_GALLERY: PhotoGalleryPayload;
  VENUE_AND_PACKAGE: VenueAndPackagePayload;
  LOCATION_MAP: LocationMapPayload;
}

export type ClientToServerEvent =
  | { type: "TEXT_MESSAGE"; text: string }
  | { type: "AUDIO_CHUNK"; data: string }
  | {
      type: "UI_USER_ACTION";
      action:
        | "SELECT_VENUE"
        | "OPEN_GALLERY"
        | "OPEN_VENUE_DETAILS"
        | "OPEN_MAP"
        | "OPEN_PACKAGES"
        | "BACK_HOME"
        | "VIEW_CHANGED";
      salon_id?: string | number;
      category?: string;
      view?: ViewName;
    }
  | { type: "INTERRUPT" }
  | { type: "VOICE_START"; greet?: boolean }
  | { type: "VOICE_STOP" };

export type ServerToClientEvent =
  | {
      type: "UI_UPDATE";
      view: ViewName;
      title?: string | null;
      payload: ViewPayloads[ViewName] | Record<string, unknown>;
    }
  | { type: "AUDIO_RESPONSE"; data: string; sample_rate: number }
  | {
      type: "TEXT_DELTA";
      message_id: string;
      role: "user" | "assistant";
      text: string;
      source: "text" | "voice";
      final: boolean;
    }
  | { type: "INTERRUPTED" }
  | { type: "AGENT_STATUS"; status: AgentStatus }
  | {
      type: "VOICE_READY";
      provider: string;
      input_sample_rate: number;
      output_sample_rate: number;
    }
  | { type: "ERROR"; message: string };
