import type { ComponentType } from "react";
import { AvailabilityView } from "@/components/views/AvailabilityView";
import { HomeRackView } from "@/components/views/HomeRackView";
import { LocationMapView } from "@/components/views/LocationMapView";
import { PackagesTableView } from "@/components/views/PackagesTableView";
import { PhotoGalleryView } from "@/components/views/PhotoGalleryView";
import { VenueAndPackageView } from "@/components/views/VenueAndPackageView";
import type { ViewName } from "@/types/events";

export const VIEW_COMPONENTS: Record<
  ViewName,
  ComponentType<{ payload?: never }>
> = {
  HOME_RACK: HomeRackView as ComponentType<{ payload?: never }>,
  VENUE_AND_PACKAGE: VenueAndPackageView as ComponentType<{ payload?: never }>,
  PHOTO_GALLERY: PhotoGalleryView as ComponentType<{ payload?: never }>,
  PACKAGES_COMPARISON: PackagesTableView as ComponentType<{ payload?: never }>,
  AVAILABILITY_TABLE: AvailabilityView as ComponentType<{ payload?: never }>,
  LOCATION_MAP: LocationMapView as ComponentType<{ payload?: never }>,
};

export const VIEW_FALLBACK_TITLES: Record<ViewName, string> = {
  HOME_RACK: "Nuestros Salones de Eventos",
  VENUE_AND_PACKAGE: "Detalle y Cotización del Salón",
  PHOTO_GALLERY: "Galería de Salones y Montajes",
  PACKAGES_COMPARISON: "Comparativa de Paquetes",
  AVAILABILITY_TABLE: "Disponibilidad de Fechas y Turnos",
  LOCATION_MAP: "Ubicación de Nuestras Sucursales",
};
