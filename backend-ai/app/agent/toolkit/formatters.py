from __future__ import annotations

from typing import Any

from app.services.reservations.mappers import normalize_text

CATEGORY_ALIASES: dict[str, str] = {
    "salon": "salon",
    "salones": "salon",
    "vista": "salon",
    "general": "salon",
    "local": "salon",
    "espacio": "salon",
    "materiales": "materiales",
    "mobiliario": "materiales",
    "sillas": "materiales",
    "manteleria": "materiales",
    "vajilla": "materiales",
    "decoracion": "decoracion",
    "flores": "decoracion",
    "arreglos": "decoracion",
    "montaje": "montaje",
    "montajes": "montaje",
    "todas": "todas",
    "todos": "todas",
    "todo": "todas",
    "all": "todas",
}


def format_venue_details(v: dict[str, Any]) -> str:
    corkage = "Descorche libre incluido" if v.get("free_corkage") else "Consultar descorche"
    parts = [
        f"{v['nombre']} ({v.get('sucursal', '')})",
        f"Capacidad: {v.get('capacidad_min', 0)}-{v.get('capacidad_max', 0)} personas",
        f"Dirección: {v.get('direccion', 'Consultar')}",
        f"Horario: {v.get('horario_atencion', 'Consultar')}",
    ]
    if v.get("extra_hour_rate"):
        parts.append(f"Hora extra: {v['extra_hour_rate']:,.0f} BOB")
    if v.get("default_booking_fee"):
        parts.append(f"Anticipo base: {v['default_booking_fee']:,.0f} BOB")
    if v.get("default_security_deposit"):
        parts.append(f"Garantía: {v['default_security_deposit']:,.0f} BOB")
    parts.append(corkage)
    if v.get("descripcion_corta"):
        parts.append(f"Descripción: {v['descripcion_corta']}")
    return " | ".join(parts)


def truncate(text: str, limit: int = 1500) -> str:
    if len(text) <= limit:
        return text
    return text[: limit - 3].rstrip() + "..."


def normalize_category(category: str | None) -> str:
    if not category:
        return "salon"
    norm = normalize_text(category)
    return CATEGORY_ALIASES.get(norm, "salon")


def match_package(packages: list[dict[str, Any]], package_name: str) -> dict[str, Any] | None:
    if not packages:
        return None
    if not package_name or not package_name.strip():
        return packages[0]
    query_norm = normalize_text(package_name)
    for pkg in packages:
        if normalize_text(pkg.get("nombre", "")) == query_norm:
            return pkg
    for pkg in packages:
        pkg_norm = normalize_text(pkg.get("nombre", ""))
        if query_norm in pkg_norm or pkg_norm in query_norm:
            return pkg
    query_tokens = {tok for tok in query_norm.split() if len(tok) > 2}
    best_pkg: dict[str, Any] | None = None
    best_overlap = 0
    for pkg in packages:
        pkg_tokens = {
            tok for tok in normalize_text(pkg.get("nombre", "")).split() if len(tok) > 2
        }
        overlap = len(query_tokens & pkg_tokens)
        if overlap > best_overlap:
            best_overlap = overlap
            best_pkg = pkg
    return best_pkg or packages[0]

