from __future__ import annotations

import unicodedata
from typing import Any
from urllib.parse import urlsplit


def normalize_text(text: str) -> str:
    decomposed = unicodedata.normalize("NFKD", text)
    stripped = "".join(ch for ch in decomposed if not unicodedata.combining(ch))
    return " ".join(stripped.lower().strip().split())


def extract_origin(base_url: str) -> str:
    parts = urlsplit(base_url)
    if parts.scheme and parts.netloc:
        return f"{parts.scheme}://{parts.netloc}"
    return ""


def to_float(value: Any, default: float = 0.0) -> float:
    if value is None or value == "":
        return default
    try:
        return float(value)
    except (TypeError, ValueError):
        return default


def format_curfew_time(raw_curfew: Any) -> str:
    text = str(raw_curfew or "").strip()
    if not text:
        return ""
    if "T" in text:
        text = text.split("T", 1)[1]
    return text[:5]


def resolve_media_url(url: Any, origin: str) -> str:
    if isinstance(url, dict):
        url = url.get("url") or url.get("url_imagen") or url.get("photoUrl")
    if not isinstance(url, str) or not url.strip():
        return ""
    cleaned = url.strip()
    if cleaned.startswith(("http://", "https://", "data:")):
        return cleaned
    if cleaned.startswith("/") and origin:
        return f"{origin}{cleaned}"
    return cleaned


def classify_inventory_category(category_name: str) -> str:
    norm = normalize_text(category_name)
    if any(tok in norm for tok in ("decor", "flor", "centro", "arreglo", "ilumin")):
        return "decoracion"
    if any(tok in norm for tok in ("montaje", "escenario", "pista", "tarima", "carpa")):
        return "montaje"
    return "materiales"


def flatten_overview_items(overview: dict[str, Any]) -> list[str]:
    sections = overview.get("sections") or {}
    items: list[str] = []
    for inc in sections.get("inclusions") or []:
        for text in inc.get("items") or []:
            if text and text not in items:
                items.append(str(text))
    for item_sec in sections.get("items") or []:
        for fixed in item_sec.get("fixed") or []:
            if fixed and fixed not in items:
                items.append(str(fixed))
        for choice in item_sec.get("choices") or []:
            title = choice.get("title") or "Opciones"
            opts = choice.get("options") or []
            if opts:
                label = f"{title}: {', '.join(opts[:3])}"
                if label not in items:
                    items.append(label)
    addons = sections.get("addons") or {}
    for inc_addon in addons.get("included") or []:
        if inc_addon and inc_addon not in items:
            items.append(str(inc_addon))
    return items


def extract_venue_pricing_tiers(
    pkg: dict[str, Any],
    venue_name: str,
) -> list[dict[str, Any]]:
    tiers = (pkg.get("sections") or {}).get("pricingTiers") or []
    target_norm = normalize_text(venue_name)
    matched: list[dict[str, Any]] = []
    fallback: list[dict[str, Any]] = []
    for venue_tier in tiers:
        conditions = venue_tier.get("conditions") or []
        fallback.extend(conditions)
        if normalize_text(str(venue_tier.get("venue") or "")) == target_norm:
            matched.extend(conditions)
    return matched or fallback


def normalize_venue(v: dict[str, Any], origin: str) -> dict[str, Any]:
    address = str(v.get("address") or "")
    branch = address.split(",")[0].strip() if "," in address else (address or "Santa Cruz")
    photo_url = resolve_media_url(v.get("photoUrl"), origin)
    photos_urls = [
        resolve_media_url(u, origin)
        for u in (v.get("photosUrls") or [])
        if u
    ]
    if not photo_url and photos_urls:
        photo_url = photos_urls[0]

    curfew = format_curfew_time(v.get("maxCurfewTime"))
    included_hours = int(v.get("includedHours") or 8)
    schedule = (
        f"Hasta {curfew} ({included_hours}h incluidas)"
        if curfew
        else f"{included_hours}h incluidas por evento"
    )
    return {
        "id": str(v["id"]),
        "slug": v.get("slug", ""),
        "nombre": v.get("name", ""),
        "sucursal": branch,
        "capacidad_min": int(v.get("capacityMin") or 0),
        "capacidad_max": int(v.get("capacityMax") or 0),
        "direccion": address,
        "lat": to_float(v.get("latitude")),
        "lng": to_float(v.get("longitude")),
        "foto_portada": photo_url,
        "photos_urls": photos_urls,
        "horario_atencion": schedule,
        "descripcion_corta": v.get("description") or "",
        "included_hours": included_hours,
        "extra_hour_rate": to_float(v.get("extraHourRate")),
        "default_booking_fee": to_float(v.get("defaultBookingFee")),
        "default_security_deposit": to_float(v.get("defaultSecurityDeposit")),
        "free_corkage": bool(v.get("freeCorkage", False)),
    }

