import {
  Armchair,
  Building2,
  Flower2,
  Layers,
  type LucideIcon,
} from "lucide-react";

export interface CategoryStep {
  step: string;
  id: string;
  label: string;
  subtitle: string;
  icon: LucideIcon;
}

export const GALLERY_CATEGORIES: CategoryStep[] = [
  {
    step: "01",
    id: "salon",
    label: "Salón",
    subtitle: "Arquitectura y vistas",
    icon: Building2,
  },
  {
    step: "02",
    id: "materiales",
    label: "Materiales y sillas",
    subtitle: "Mobiliario y menaje",
    icon: Armchair,
  },
  {
    step: "03",
    id: "decoracion",
    label: "Decoración",
    subtitle: "Arreglos y ambientación",
    icon: Flower2,
  },
  {
    step: "04",
    id: "montaje",
    label: "Montajes",
    subtitle: "Pistas y escenarios",
    icon: Layers,
  },
];
