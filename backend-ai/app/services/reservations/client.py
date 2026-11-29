from __future__ import annotations

import asyncio
from datetime import date, timedelta
from typing import Any

from app.services.reservations.http_base import ReservationsAPIError, ReservationsHttpBase
from app.services.reservations.mappers import (
    classify_inventory_category,
    extract_venue_pricing_tiers,
    flatten_overview_items,
    normalize_text,
    normalize_venue,
    resolve_media_url,
)


class ReservationsClient(ReservationsHttpBase):
    async def _cached_pages(self, cache_key: str, path: str) -> list[dict[str, Any]]:
        cached = self._get_cached(cache_key)
        if cached is not None:
            return cached
        data = await self._get_all_pages(path)
        self._set_cached(cache_key, data)
        return data

    async def get_venues(self) -> list[dict[str, Any]]:
        cache_key = "venues"
        cached = self._get_cached(cache_key)
        if cached is not None:
            return cached
        raw_venues = await self._get_all_pages("/venues/published")
        venues = [normalize_venue(v, self._origin) for v in raw_venues]
        self._set_cached(cache_key, venues)
        return venues

    async def get_venue_by_slug(self, slug: str) -> dict[str, Any]:
        raw = await self._get(f"/venues/by-slug/{slug}")
        return normalize_venue(raw, self._origin)

    async def get_holidays(self) -> list[dict[str, Any]]:
        return await self._cached_pages("holidays_active", "/holidays/active")

    async def get_package_overviews(self, event_type: str | None = None) -> list[dict[str, Any]]:
        cache_key = f"package_overview:{event_type or 'all'}"
        cached = self._get_cached(cache_key)
        if cached is not None:
            return cached
        params = {"eventType": event_type} if event_type else None
        data = await self._get("/package-overview", params=params)
        result = data if isinstance(data, list) else []
        self._set_cached(cache_key, result)
        return result

    async def get_package_catalog(
        self,
        package_id: str,
        guest_count: int | None = None,
    ) -> dict[str, Any]:
        params = {"guestCount": guest_count} if guest_count is not None else None
        return await self._get(f"/packages/{package_id}/catalog", params=params)

    async def get_addons(self) -> list[dict[str, Any]]:
        return await self._cached_pages("addons_active", "/addons/active")

    async def get_inventory_categories(self) -> list[dict[str, Any]]:
        return await self._cached_pages("inventory_categories", "/inventory-categories")

    async def get_inventory_items(self) -> list[dict[str, Any]]:
        return await self._cached_pages("inventory_items_active", "/inventory-items/active")

    async def check_venue_availability(
        self,
        venue_id: str,
        start_time: str,
        end_time: str,
        exclude_reservation_id: str | None = None,
    ) -> dict[str, Any]:
        return await self._get(
            "/availability/venue",
            params={
                "venueId": venue_id,
                "startTime": start_time,
                "endTime": end_time,
                "excludeReservationId": exclude_reservation_id,
            },
        )

    async def check_inventory_availability(
        self,
        event_date: str,
        item_ids: list[str] | None = None,
        exclude_reservation_id: str | None = None,
    ) -> list[dict[str, Any]]:
        params: dict[str, Any] = {"eventDate": event_date}
        if item_ids:
            params["itemIds"] = ",".join(item_ids)
        if exclude_reservation_id:
            params["excludeReservationId"] = exclude_reservation_id
        return await self._get_all_pages("/availability/inventory", params=params)

    async def calculate_quote(
        self,
        venue_id: str,
        package_id: str,
        event_date: str,
        guest_count: int,
        start_time: str | None = None,
        extra_hours: int = 0,
        discount_amount: float = 0.0,
        addons: list[dict[str, Any]] | None = None,
        items: list[dict[str, Any]] | None = None,
    ) -> dict[str, Any]:
        body: dict[str, Any] = {
            "venueId": venue_id,
            "packageId": package_id,
            "eventDate": event_date,
            "guestCount": guest_count,
            "extraHours": extra_hours,
            "discountAmount": discount_amount,
        }
        if start_time:
            body["startTime"] = start_time
        if addons:
            body["addons"] = addons
        if items:
            body["items"] = items
        return await self._post("/quotes/calculate", json_body=body)

    async def _get_day_availability(
        self,
        venue: dict[str, Any],
        target_date: date,
    ) -> dict[str, Any]:
        tz_offset = self._tz_offset_str(target_date)
        date_str = target_date.isoformat()
        next_date_str = (target_date + timedelta(days=1)).isoformat()

        shifts = [
            ("mañana", "09:00", "14:00", f"{date_str}T09:00:00{tz_offset}", f"{date_str}T14:00:00{tz_offset}"),
            ("tarde", "14:00", "19:00", f"{date_str}T14:00:00{tz_offset}", f"{date_str}T19:00:00{tz_offset}"),
            ("noche", "19:00", "03:00", f"{date_str}T19:00:00{tz_offset}", f"{next_date_str}T03:00:00{tz_offset}"),
        ]

        full_check = await self.check_venue_availability(
            venue_id=venue["id"],
            start_time=f"{date_str}T09:00:00{tz_offset}",
            end_time=f"{next_date_str}T03:00:00{tz_offset}",
        )
        if full_check.get("available", True):
            bloques = [
                {
                    "turno": turno,
                    "hora_inicio": h_ini,
                    "hora_fin": h_fin,
                    "estado": "libre",
                }
                for turno, h_ini, h_fin, _, _ in shifts
            ]
        else:
            shift_checks = await asyncio.gather(
                *[
                    self.check_venue_availability(
                        venue_id=venue["id"],
                        start_time=s_iso,
                        end_time=e_iso,
                    )
                    for _, _, _, s_iso, e_iso in shifts
                ]
            )
            bloques = [
                {
                    "turno": turno,
                    "hora_inicio": h_ini,
                    "hora_fin": h_fin,
                    "estado": "libre" if chk.get("available", False) else "ocupado",
                }
                for (turno, h_ini, h_fin, _, _), chk in zip(shifts, shift_checks)
            ]

        return {
            "venue_id": venue["id"],
            "venue_nombre": venue["nombre"],
            "fecha": date_str,
            "bloques": bloques,
        }

    async def get_availability(
        self,
        venue_id: str | int | None = None,
        date_from: str | None = None,
        date_to: str | None = None,
    ) -> list[dict[str, Any]]:
        venues = await self.get_venues()
        if venue_id is not None:
            target_id = str(venue_id)
            venues = [v for v in venues if str(v["id"]) == target_id]
        if not venues:
            return []

        today = date.today()
        start_d = date.fromisoformat(date_from) if date_from else today
        end_d = date.fromisoformat(date_to) if date_to else start_d
        if end_d < start_d:
            end_d = start_d
        total_days = min(14, (end_d - start_d).days + 1)
        dates = [start_d + timedelta(days=i) for i in range(total_days)]

        tasks = [
            self._get_day_availability(venue, d)
            for d in dates
            for venue in venues
        ]
        return list(await asyncio.gather(*tasks))

    async def get_packages(
        self,
        venue_id: str | int | None = None,
        guests: int | None = None,
        max_budget: float | None = None,
        event_date: str | None = None,
    ) -> list[dict[str, Any]]:
        venues, overviews = await asyncio.gather(
            self.get_venues(),
            self.get_package_overviews(),
        )
        if venue_id is not None:
            target_id = str(venue_id)
            venues = [v for v in venues if str(v["id"]) == target_id]
        if guests is not None:
            venues = [
                v
                for v in venues
                if v["capacidad_min"] <= guests <= v["capacidad_max"]
            ]
        if not venues or not overviews:
            return []

        ref_date = event_date or self._default_quote_date()
        packages_out: list[dict[str, Any]] = []

        if guests is not None:
            async def _quote_pair(venue: dict[str, Any], pkg: dict[str, Any]) -> dict[str, Any] | None:
                try:
                    quote = await self.calculate_quote(
                        venue_id=venue["id"],
                        package_id=pkg["id"],
                        event_date=ref_date,
                        guest_count=guests,
                    )
                except ReservationsAPIError as exc:
                    if exc.status_code in (400, 404):
                        return None
                    raise
                pricing = quote.get("pricing") or {}
                total_amount = float(pricing.get("totalEventAmount") or 0.0)
                return {
                    "id": str(pkg["id"]),
                    "venue_id": str(venue["id"]),
                    "venue_nombre": venue["nombre"],
                    "nombre": pkg["name"],
                    "slug": pkg.get("slug", ""),
                    "event_type": pkg.get("eventType", ""),
                    "descripcion": pkg.get("description") or "",
                    "precio_calculado": total_amount,
                    "precio_por_persona": float(pricing.get("appliedPricePerPerson") or 0.0),
                    "moneda": quote.get("currency", "BOB"),
                    "personas_min": venue["capacidad_min"],
                    "personas_max": venue["capacidad_max"],
                    "horas": int(quote.get("includedHours") or pkg.get("includedHours") or 8),
                    "included_waiters": quote.get("includedWaiters"),
                    "payment_terms": quote.get("paymentTerms"),
                    "items_incluidos": flatten_overview_items(pkg),
                    "sections": pkg.get("sections") or {},
                    "pricing_tiers": extract_venue_pricing_tiers(pkg, venue["nombre"]),
                }

            results = await asyncio.gather(
                *[_quote_pair(v, p) for v in venues for p in overviews]
            )
            packages_out = [r for r in results if r is not None]
        else:
            venues_by_name = {normalize_text(v["nombre"]): v for v in venues}
            for pkg in overviews:
                tiers = (pkg.get("sections") or {}).get("pricingTiers") or []
                for venue_tier in tiers:
                    v_match = venues_by_name.get(normalize_text(venue_tier.get("venue", "")))
                    if not v_match:
                        continue
                    conditions = venue_tier.get("conditions") or []
                    if not conditions:
                        continue
                    min_p = min(float(c.get("pricePerPerson") or 0.0) for c in conditions)
                    min_g = min(int(c.get("minGuests") or v_match["capacidad_min"]) for c in conditions)
                    max_g = max(int(c.get("maxGuests") or v_match["capacidad_max"]) for c in conditions)
                    currency = conditions[0].get("currency", "BOB")
                    packages_out.append(
                        {
                            "id": str(pkg["id"]),
                            "venue_id": str(v_match["id"]),
                            "venue_nombre": v_match["nombre"],
                            "nombre": pkg["name"],
                            "slug": pkg.get("slug", ""),
                            "event_type": pkg.get("eventType", ""),
                            "descripcion": pkg.get("description") or "",
                            "precio_calculado": round(min_p * v_match["capacidad_min"], 2),
                            "precio_por_persona": min_p,
                            "moneda": currency,
                            "personas_min": min_g,
                            "personas_max": max_g,
                            "horas": int(pkg.get("includedHours") or 8),
                            "items_incluidos": flatten_overview_items(pkg),
                            "sections": pkg.get("sections") or {},
                            "pricing_tiers": conditions,
                        }
                    )

        if max_budget is not None:
            packages_out = [p for p in packages_out if p["precio_calculado"] <= max_budget]

        packages_out.sort(key=lambda p: p["precio_calculado"])
        return packages_out

    async def get_media(
        self,
        venue_id: str | int | None = None,
        category: str | None = None,
    ) -> list[dict[str, Any]]:
        cat_clean = category.strip().lower() if category else None
        cache_key = f"media:{venue_id}:{cat_clean}"
        cached = self._get_cached(cache_key)
        if cached is not None:
            return cached

        venues = await self.get_venues()
        target_id = str(venue_id) if venue_id is not None else None
        selected_venues = [v for v in venues if target_id is None or str(v["id"]) == target_id]

        photos: list[dict[str, Any]] = []
        if cat_clean in (None, "salon", "todas"):
            for v in selected_venues:
                seen_urls: set[str] = set()
                all_urls = [v["foto_portada"], *v.get("photos_urls", [])]
                for idx, url in enumerate(all_urls):
                    if not url or url in seen_urls:
                        continue
                    seen_urls.add(url)
                    photos.append(
                        {
                            "titulo": v["nombre"] if idx == 0 else f"{v['nombre']} — Vista {idx + 1}",
                            "categoria": "salon",
                            "url_imagen": url,
                            "venue_id": v["id"],
                        }
                    )

        if cat_clean in (None, "materiales", "decoracion", "montaje", "todas"):
            try:
                inventory_items = await self.get_inventory_items()
            except ReservationsAPIError:
                if cat_clean in (None, "todas"):
                    inventory_items = []
                else:
                    raise
            for item in inventory_items:
                cat_obj = item.get("category") or {}
                mapped_cat = classify_inventory_category(str(cat_obj.get("name") or ""))
                if cat_clean not in (None, "todas") and mapped_cat != cat_clean:
                    continue
                main_url = resolve_media_url(item.get("photoUrl"), self._origin)
                extra_urls = [
                    resolve_media_url(u, self._origin)
                    for u in (item.get("photosUrls") or [])
                    if u
                ]
                item_urls = [u for u in [main_url, *extra_urls] if u]
                for url in item_urls:
                    photos.append(
                        {
                            "titulo": item.get("name", "Mobiliario"),
                            "categoria": mapped_cat,
                            "url_imagen": url,
                            "venue_id": target_id or (venues[0]["id"] if venues else ""),
                        }
                    )

        self._set_cached(cache_key, photos)
        return photos

    async def get_knowledge(self) -> list[dict[str, Any]]:
        venues, overviews, holidays = await asyncio.gather(
            self.get_venues(),
            self.get_package_overviews(),
            self.get_holidays(),
        )
        docs: list[dict[str, Any]] = []

        for v in venues:
            corkage_text = "Permite descorche libre." if v.get("free_corkage") else "Consultar política de descorche."
            docs.append(
                {
                    "document_id": f"venue_{v['id']}",
                    "salon_id": v["id"],
                    "tipo": "salones",
                    "titulo": f"{v['nombre']} — Ficha y Políticas del Salón",
                    "contenido": (
                        f"Salón {v['nombre']} ubicado en {v['direccion']}. "
                        f"Capacidad de {v['capacidad_min']} a {v['capacidad_max']} invitados. "
                        f"{v.get('descripcion_corta', '')} "
                        f"Horario: {v.get('horario_atencion', '')}. "
                        f"Anticipo base de reserva: {v.get('default_booking_fee', 0)} BOB; "
                        f"garantía reembolsable: {v.get('default_security_deposit', 0)} BOB; "
                        f"tarifa de hora extra: {v.get('extra_hour_rate', 0)} BOB. {corkage_text}"
                    ).strip(),
                }
            )

        for pkg in overviews:
            items_text = "; ".join(flatten_overview_items(pkg)[:20])
            docs.append(
                {
                    "document_id": f"package_{pkg['id']}",
                    "salon_id": None,
                    "tipo": "paquetes",
                    "titulo": f"{pkg['name']} ({pkg.get('eventType', 'EVENTO')})",
                    "contenido": (
                        f"{pkg.get('description') or pkg['name']}. "
                        f"Incluye {pkg.get('includedHours', 8)} horas de evento. "
                        f"Detalles: {items_text}."
                    ).strip(),
                }
            )

        if holidays:
            holiday_lines = [
                f"{h.get('holidayDate', '')[:10]}: {h.get('name', '')} ({h.get('scope', '')})"
                for h in holidays
            ]
            docs.append(
                {
                    "document_id": "holidays_calendar",
                    "salon_id": None,
                    "tipo": "politicas",
                    "titulo": "Calendario de Feriados y Tarifas Especiales",
                    "contenido": "Feriados activos con tarifa especial aplicable: " + "; ".join(holiday_lines),
                }
            )

        return docs

    async def find_venue(self, name: str) -> dict[str, Any] | None:
        if not name or not name.strip():
            return None
        venues = await self.get_venues()
        query_norm = normalize_text(name)

        for venue in venues:
            if normalize_text(venue.get("nombre", "")) == query_norm:
                return venue

        for venue in venues:
            venue_norm = normalize_text(venue.get("nombre", ""))
            if query_norm in venue_norm or venue_norm in query_norm:
                return venue

        generic_tokens = {"salon", "salones", "gran", "evento", "eventos", "con", "para"}
        query_tokens = {
            tok for tok in query_norm.split() if len(tok) > 2 and tok not in generic_tokens
        }
        best_venue: dict[str, Any] | None = None
        best_score = 0
        for venue in venues:
            venue_tokens = {
                tok
                for tok in normalize_text(venue.get("nombre", "")).split()
                if len(tok) > 2 and tok not in generic_tokens
            }
            overlap = len(query_tokens & venue_tokens)
            if overlap > best_score:
                best_score = overlap
                best_venue = venue
        return best_venue if best_score > 0 else None

