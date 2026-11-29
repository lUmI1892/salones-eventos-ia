from __future__ import annotations

import logging
from typing import Any

from app.agent.toolkit.formatters import (
    format_venue_details,
    match_package,
    normalize_category,
    truncate,
)
from app.services.rag_service import RagService
from app.services.reservations.mappers import normalize_text
from app.services.reservations_client import ReservationsAPIError, ReservationsClient

logger = logging.getLogger(__name__)


class ToolKit:
    def __init__(self, client: ReservationsClient, rag: RagService) -> None:
        self.client = client
        self.rag = rag

    async def _valid_venue_names(self) -> str:
        try:
            venues = await self.client.get_venues()
            return ", ".join(v["nombre"] for v in venues)
        except Exception:
            return "(no se pudo obtener el listado de salones)"

    async def _find_venue_by_id(
        self,
        salon_id: str | int,
        error_prefix: str,
    ) -> tuple[dict[str, Any] | None, dict[str, Any] | None]:
        try:
            venues = await self.client.get_venues()
        except ReservationsAPIError as exc:
            return None, {"llm_summary": f"{error_prefix} {salon_id}: {exc}", "ui_event": None}
        venue = next((v for v in venues if str(v["id"]) == str(salon_id)), None)
        if venue is None:
            return None, {"llm_summary": f"Salón {salon_id} no encontrado.", "ui_event": None}
        return venue, None

    async def listar_salones(self) -> dict[str, Any]:
        try:
            venues = await self.client.get_venues()
        except ReservationsAPIError as exc:
            return {"llm_summary": f"No se pudieron consultar los salones: {exc}", "ui_event": None}

        lines = [f"- {format_venue_details(v)}" for v in venues]
        summary = "Salones disponibles:\n" + "\n".join(lines) if lines else "No hay salones activos registrados."
        return {
            "llm_summary": truncate(summary),
            "ui_event": {
                "type": "UI_UPDATE",
                "view": "HOME_RACK",
                "title": "Nuestros Salones de Eventos",
                "payload": {"venues": venues},
            },
        }

    async def consultar_disponibilidad(
        self,
        fecha_inicio: str,
        fecha_fin: str,
        salon_nombre: str | None = None,
    ) -> dict[str, Any]:
        venue: dict[str, Any] | None = None
        try:
            if salon_nombre:
                venue = await self.client.find_venue(salon_nombre)
                if venue is None:
                    valid = await self._valid_venue_names()
                    return {
                        "llm_summary": f"No encontré un salón llamado '{salon_nombre}'. Salones válidos: {valid}.",
                        "ui_event": None,
                    }
            days = await self.client.get_availability(
                venue_id=venue["id"] if venue else None,
                date_from=fecha_inicio,
                date_to=fecha_fin,
            )
        except ReservationsAPIError as exc:
            return {"llm_summary": f"No se pudo consultar la disponibilidad: {exc}", "ui_event": None}

        summary_lines: list[str] = []
        for entry in days[:10]:
            bloques = entry.get("bloques", [])
            libres = [b["turno"] for b in bloques if b.get("estado") == "libre"]
            free_label = ", ".join(libres) if libres else "sin turnos libres"
            summary_lines.append(
                f"- {entry['fecha']} ({entry['venue_nombre']}): {len(libres)} libres ({free_label})"
            )

        extra = f"\nMostrando {len(summary_lines)} de {len(days)} registros en pantalla." if len(days) > 10 else ""
        header = (
            f"Disponibilidad para {venue['nombre']} del {fecha_inicio} al {fecha_fin}:"
            if venue
            else f"Disponibilidad general del {fecha_inicio} al {fecha_fin}:"
        )
        summary = header + "\n" + ("\n".join(summary_lines) if summary_lines else "Sin fechas en el rango.") + extra

        return {
            "llm_summary": truncate(summary),
            "ui_event": {
                "type": "UI_UPDATE",
                "view": "AVAILABILITY_TABLE",
                "title": f"Disponibilidad — {venue['nombre']}" if venue else "Disponibilidad de Salones",
                "payload": {
                    "venue": venue,
                    "date_from": fecha_inicio,
                    "date_to": fecha_fin,
                    "days": days,
                },
            },
        }

    async def buscar_paquetes(
        self,
        cantidad_personas: int | None = None,
        presupuesto_max: float | None = None,
        fecha_evento: str | None = None,
        salon_nombre: str | None = None,
        paquete_nombre: str | None = None,
    ) -> dict[str, Any]:
        venue: dict[str, Any] | None = None
        try:
            if salon_nombre and salon_nombre.strip():
                venue = await self.client.find_venue(salon_nombre)
                if venue is None:
                    valid = await self._valid_venue_names()
                    return {
                        "llm_summary": f"No encontré un salón llamado '{salon_nombre}'. Salones válidos: {valid}.",
                        "ui_event": None,
                    }
            packages = await self.client.get_packages(
                venue_id=venue["id"] if venue else None,
                guests=cantidad_personas,
                max_budget=presupuesto_max,
                event_date=fecha_evento,
            )
            venues = await self.client.get_venues()
        except ReservationsAPIError as exc:
            return {"llm_summary": f"No se pudieron cotizar paquetes: {exc}", "ui_event": None}

        if paquete_nombre and paquete_nombre.strip() and packages:
            matched_pkg = match_package(packages, paquete_nombre)
            if matched_pkg is not None:
                packages = [matched_pkg]

        venue_names = {str(v["id"]): v["nombre"] for v in venues}
        target_guests = cantidad_personas or 0
        if packages:
            lines: list[str] = []
            for p in packages[:8]:
                v_label = p.get("venue_nombre") or venue_names.get(str(p["venue_id"]), "Salón")
                moneda = p.get("moneda", "BOB")
                if cantidad_personas is not None:
                    price_str = f"{p['precio_calculado']:,.2f} {moneda}"
                else:
                    per_person = p.get("precio_por_persona") or 0
                    price_str = (
                        f"desde {per_person:,.2f} {moneda}/pers. (base {p['precio_calculado']:,.2f} {moneda})"
                        if per_person
                        else f"base {p['precio_calculado']:,.2f} {moneda}"
                    )
                lines.append(
                    f"- {p['nombre']} ({v_label}): {price_str} "
                    f"({p['horas']}h, {p['personas_min']}-{p['personas_max']} pers.)"
                )
            scope = f" para {cantidad_personas} personas" if cantidad_personas is not None else ""
            venue_note = f" en {venue['nombre']}" if venue else ""
            summary = f"Paquetes disponibles{venue_note}{scope}:\n" + "\n".join(lines)
        else:
            budget_note = f" con presupuesto máximo de {presupuesto_max:,.2f}" if presupuesto_max is not None else ""
            scope = f" para {cantidad_personas} personas" if cantidad_personas is not None else ""
            venue_note = f" en {venue['nombre']}" if venue else ""
            summary = f"No se encontraron paquetes{venue_note}{scope}{budget_note}."

        if venue and cantidad_personas is not None:
            title = f"Paquetes en {venue['nombre']} ({cantidad_personas} personas)"
        elif venue:
            title = f"Paquetes — {venue['nombre']}"
        elif cantidad_personas is not None:
            title = f"Comparativa de Paquetes ({cantidad_personas} personas)"
        else:
            title = "Comparativa de Paquetes Disponibles"

        return {
            "llm_summary": truncate(summary),
            "ui_event": {
                "type": "UI_UPDATE",
                "view": "PACKAGES_COMPARISON",
                "title": title,
                "payload": {
                    "guests": target_guests,
                    "max_budget": presupuesto_max,
                    "venue": venue,
                    "packages": packages,
                },
            },
        }

    async def mostrar_galeria(
        self,
        salon_nombre: str | None = None,
        categoria: str = "salon",
    ) -> dict[str, Any]:
        norm_cat = normalize_category(categoria)
        api_cat = None if norm_cat == "todas" else norm_cat
        venue: dict[str, Any] | None = None
        try:
            if salon_nombre:
                venue = await self.client.find_venue(salon_nombre)
                if venue is None:
                    valid = await self._valid_venue_names()
                    return {
                        "llm_summary": f"No encontré un salón llamado '{salon_nombre}'. Salones válidos: {valid}.",
                        "ui_event": None,
                    }
            photos = await self.client.get_media(
                venue_id=venue["id"] if venue else None,
                category=api_cat,
            )
        except ReservationsAPIError as exc:
            return {"llm_summary": f"No se pudo cargar la galería: {exc}", "ui_event": None}

        target_label = venue["nombre"] if venue else "todos los salones"
        summary = f"Se muestran {len(photos)} fotografías de {target_label} en categoría '{norm_cat}'."
        return {
            "llm_summary": truncate(summary),
            "ui_event": {
                "type": "UI_UPDATE",
                "view": "PHOTO_GALLERY",
                "title": f"Galería — {venue['nombre']}" if venue else "Galería de Salones y Montajes",
                "payload": {
                    "venue": venue,
                    "category": norm_cat,
                    "photos": photos,
                },
            },
        }

    async def obtener_detalle_completo(
        self,
        salon_nombre: str,
        paquete_nombre: str | None = None,
        personas: int | None = None,
    ) -> dict[str, Any]:
        try:
            venue = await self.client.find_venue(salon_nombre)
            if venue is None:
                valid = await self._valid_venue_names()
                return {
                    "llm_summary": f"No encontré un salón llamado '{salon_nombre}'. Salones válidos: {valid}.",
                    "ui_event": None,
                }

            target_guests = personas if personas is not None and personas > 0 else 0
            capacity_warning = ""
            if target_guests > 0:
                packages = await self.client.get_packages(venue_id=venue["id"], guests=target_guests)
                if not packages:
                    packages = await self.client.get_packages(venue_id=venue["id"])
                    capacity_warning = (
                        f" (Nota: ningún paquete de este salón encaja exactamente con {target_guests} invitados; "
                        "se muestra el catálogo del salón)."
                    )
            else:
                packages = await self.client.get_packages(venue_id=venue["id"])

            selected_pkg = match_package(packages, paquete_nombre or "")
            photos = await self.client.get_media(venue_id=venue["id"], category="salon")
            if not photos:
                photos = await self.client.get_media(venue_id=venue["id"])
        except ReservationsAPIError as exc:
            return {"llm_summary": f"Error al obtener detalles del salón: {exc}", "ui_event": None}

        highlights: list[str] = []
        if self.rag.available:
            rag_results = await self.rag.search(
                f"{venue['nombre']} descripción características ambiente",
                salon_id=venue["id"],
                k=3,
            )
            for item in rag_results[:3]:
                snippet = " ".join(item.contenido.split())
                if len(snippet) > 200:
                    snippet = snippet[:197].rstrip() + "..."
                if snippet:
                    highlights.append(snippet)

        if not highlights:
            if venue.get("descripcion_corta"):
                highlights.append(str(venue["descripcion_corta"]))
            if venue.get("horario_atencion"):
                highlights.append(f"Horario: {venue['horario_atencion']}")
            if venue.get("free_corkage"):
                highlights.append("Permite descorche libre sin recargo.")

        if selected_pkg:
            if target_guests > 0:
                pkg_desc = (
                    f"Paquete '{selected_pkg['nombre']}' cotizado en "
                    f"{selected_pkg['precio_calculado']:,.2f} {selected_pkg.get('moneda', 'BOB')} "
                    f"({selected_pkg['horas']} horas)."
                )
            else:
                per_person = selected_pkg.get("precio_por_persona") or 0
                pkg_desc = (
                    f"Paquete '{selected_pkg['nombre']}' desde "
                    f"{per_person:,.2f} {selected_pkg.get('moneda', 'BOB')}/persona "
                    f"({selected_pkg['horas']} horas)."
                    if per_person
                    else f"Paquete '{selected_pkg['nombre']}' ({selected_pkg['horas']} horas)."
                )
        else:
            pkg_desc = "Sin paquete específico disponible."

        all_pkgs_summary = ""
        if len(packages) > 1:
            pkg_names = ", ".join(p["nombre"] for p in packages)
            all_pkgs_summary = f" Paquetes disponibles en este salón: {pkg_names}."

        summary = (
            f"Detalle de {format_venue_details(venue)}"
            f"{' para ' + str(target_guests) + ' invitados' if target_guests > 0 else ''}. "
            f"{pkg_desc}{all_pkgs_summary}{capacity_warning}"
        )

        return {
            "llm_summary": truncate(summary),
            "ui_event": {
                "type": "UI_UPDATE",
                "view": "VENUE_AND_PACKAGE",
                "title": f"{venue['nombre']} — Detalle y Cotización",
                "payload": {
                    "venue": venue,
                    "package": selected_pkg,
                    "guests": target_guests,
                    "photos": photos,
                    "highlights": highlights,
                },
            },
        }

    async def obtener_ubicacion(self, sucursal: str | None = None) -> dict[str, Any]:
        try:
            venues = await self.client.get_venues()
        except ReservationsAPIError as exc:
            return {"llm_summary": f"No se pudieron obtener las ubicaciones: {exc}", "ui_event": None}

        locations = venues
        note = ""
        if sucursal and sucursal.strip():
            q = normalize_text(sucursal)
            filtered = [
                v
                for v in venues
                if q in normalize_text(v.get("sucursal", ""))
                or q in normalize_text(v.get("nombre", ""))
            ]
            if not filtered:
                filtered = [
                    v for v in venues if q in normalize_text(v.get("direccion", ""))
                ]
            if not filtered:
                matched_venue = await self.client.find_venue(sucursal)
                if matched_venue is not None:
                    filtered = [matched_venue]
            if filtered:
                locations = filtered
            else:
                branches = sorted({v["sucursal"] for v in venues})
                note = f"No se encontró coincidencia exacta para '{sucursal}' (sucursales disponibles: {', '.join(branches)}); se muestran todas las ubicaciones.\n"

        lines = [
            f"- {v['nombre']} ({v['sucursal']}): {v['direccion']} | Horario: {v.get('horario_atencion', 'Consultar')}"
            for v in locations
        ]
        summary = note + "Ubicaciones:\n" + "\n".join(lines)
        title_label = (
            locations[0]["nombre"]
            if len(locations) == 1 and sucursal and len(locations) < len(venues)
            else sucursal
        )
        return {
            "llm_summary": truncate(summary),
            "ui_event": {
                "type": "UI_UPDATE",
                "view": "LOCATION_MAP",
                "title": f"Ubicación — {title_label}" if sucursal and len(locations) < len(venues) else "Ubicación de Nuestras Sucursales",
                "payload": {
                    "sucursal": sucursal if len(locations) < len(venues) else None,
                    "locations": locations,
                },
            },
        }

    async def consultar_politicas_y_faq(
        self,
        pregunta: str,
        salon_id: str | int | None = None,
    ) -> dict[str, Any]:
        if not self.rag.available:
            return {
                "llm_summary": (
                    "La base de conocimiento (RAG/pgvector) no está disponible en este momento; "
                    "informa al usuario que consulte directamente con un asesor sobre políticas y reglamentos."
                ),
                "ui_event": None,
            }

        results = await self.rag.search(pregunta, salon_id=salon_id, k=4)
        if not results:
            return {
                "llm_summary": "No se encontró información en políticas o FAQ relacionada con esa pregunta.",
                "ui_event": None,
            }

        snippets = [
            f"[{r.tipo.upper()} - {r.titulo}]\n{r.contenido}"
            for r in results
        ]
        return {
            "llm_summary": truncate("\n\n".join(snippets)),
            "ui_event": None,
        }

    async def select_venue(self, salon_id: str | int) -> dict[str, Any]:
        venue, err = await self._find_venue_by_id(salon_id, "Error al cargar el salón")
        if err is not None or venue is None:
            return err or {"llm_summary": f"Salón {salon_id} no encontrado.", "ui_event": None}
        try:
            photos = await self.client.get_media(venue_id=venue["id"], category="salon")
        except ReservationsAPIError as exc:
            return {"llm_summary": f"Error al cargar el salón {salon_id}: {exc}", "ui_event": None}

        return {
            "llm_summary": f"El usuario seleccionó {venue['nombre']} en pantalla; se abrió su galería.",
            "ui_event": {
                "type": "UI_UPDATE",
                "view": "PHOTO_GALLERY",
                "title": f"Galería — {venue['nombre']}",
                "payload": {
                    "venue": venue,
                    "category": "salon",
                    "photos": photos,
                },
            },
        }

    async def open_gallery_by_id(
        self,
        salon_id: str | int | None = None,
        category: str | None = None,
    ) -> dict[str, Any]:
        norm_cat = normalize_category(category) if category else "salon"
        api_cat = None if norm_cat == "todas" else norm_cat
        try:
            venue: dict[str, Any] | None = None
            if salon_id is not None:
                venues = await self.client.get_venues()
                venue = next((v for v in venues if str(v["id"]) == str(salon_id)), None)
            photos = await self.client.get_media(
                venue_id=venue["id"] if venue else None,
                category=api_cat,
            )
        except ReservationsAPIError as exc:
            return {"llm_summary": f"Error al filtrar galería: {exc}", "ui_event": None}

        return {
            "llm_summary": f"Galería actualizada a categoría '{norm_cat}' ({len(photos)} fotos).",
            "ui_event": {
                "type": "UI_UPDATE",
                "view": "PHOTO_GALLERY",
                "title": f"Galería — {venue['nombre']}" if venue else "Galería de Salones y Montajes",
                "payload": {
                    "venue": venue,
                    "category": norm_cat,
                    "photos": photos,
                },
            },
        }

    async def open_venue_details(self, salon_id: str | int) -> dict[str, Any]:
        venue, err = await self._find_venue_by_id(salon_id, "Error al cargar detalles del salón")
        if err is not None or venue is None:
            return err or {"llm_summary": f"Salón {salon_id} no encontrado.", "ui_event": None}
        return await self.obtener_detalle_completo(salon_nombre=venue["nombre"])

    async def open_map(self, salon_id: str | int | None = None) -> dict[str, Any]:
        if salon_id is None:
            return await self.obtener_ubicacion()
        venue, err = await self._find_venue_by_id(salon_id, "Error al cargar ubicación del salón")
        if err is not None or venue is None:
            return err or {"llm_summary": f"Salón {salon_id} no encontrado.", "ui_event": None}
        return await self.obtener_ubicacion(sucursal=venue["nombre"])

    async def open_packages(self, salon_id: str | int | None = None) -> dict[str, Any]:
        if salon_id is None:
            return await self.buscar_paquetes()
        venue, err = await self._find_venue_by_id(salon_id, "Error al cargar paquetes del salón")
        if err is not None or venue is None:
            return err or {"llm_summary": f"Salón {salon_id} no encontrado.", "ui_event": None}
        return await self.buscar_paquetes(salon_nombre=venue["nombre"])

    async def execute(self, name: str, args: dict[str, Any] | None = None) -> dict[str, Any]:
        params = dict(args or {})
        try:
            if name == "listar_salones":
                return await self.listar_salones()
            if name == "consultar_disponibilidad":
                return await self.consultar_disponibilidad(
                    fecha_inicio=str(params["fecha_inicio"]),
                    fecha_fin=str(params["fecha_fin"]),
                    salon_nombre=params.get("salon_nombre"),
                )
            if name == "buscar_paquetes":
                raw_guests = params.get("cantidad_personas")
                raw_budget = params.get("presupuesto_max")
                return await self.buscar_paquetes(
                    cantidad_personas=int(raw_guests) if raw_guests is not None else None,
                    presupuesto_max=float(raw_budget) if raw_budget is not None else None,
                    fecha_evento=params.get("fecha_evento"),
                    salon_nombre=params.get("salon_nombre"),
                    paquete_nombre=params.get("paquete_nombre"),
                )
            if name == "mostrar_galeria":
                return await self.mostrar_galeria(
                    salon_nombre=params.get("salon_nombre"),
                    categoria=str(params.get("categoria") or "salon"),
                )
            if name == "obtener_detalle_completo":
                raw_personas = params.get("personas")
                return await self.obtener_detalle_completo(
                    salon_nombre=str(params["salon_nombre"]),
                    paquete_nombre=params.get("paquete_nombre"),
                    personas=int(raw_personas) if raw_personas is not None else None,
                )
            if name == "obtener_ubicacion":
                return await self.obtener_ubicacion(sucursal=params.get("sucursal"))
            if name == "consultar_politicas_y_faq":
                raw_salon = params.get("salon_id")
                return await self.consultar_politicas_y_faq(
                    pregunta=str(params["pregunta"]),
                    salon_id=raw_salon if raw_salon is not None else None,
                )
            return {"llm_summary": f"Herramienta desconocida: {name}", "ui_event": None}
        except KeyError as exc:
            return {"llm_summary": f"Falta el parámetro obligatorio {exc} para {name}.", "ui_event": None}
        except Exception as exc:
            logger.exception("Error inesperado ejecutando herramienta %s", name)
            return {"llm_summary": f"Error al ejecutar {name}: {exc}", "ui_event": None}

