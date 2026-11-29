from __future__ import annotations

from typing import Any, Optional

from langchain_core.tools import tool

from app.agent.toolkit.core import ToolKit


def build_langchain_tools(toolkit: ToolKit) -> list[Any]:
    @tool(
        response_format="content_and_artifact",
        description="Lista todos los salones de eventos disponibles con sus capacidades y sucursales, mostrando el rack inicial en pantalla.",
    )
    async def listar_salones() -> tuple[str, dict[str, Any] | None]:
        result = await toolkit.listar_salones()
        return result["llm_summary"], result["ui_event"]

    @tool(
        response_format="content_and_artifact",
        description="Consulta horarios libres y ocupados entre fecha_inicio y fecha_fin (formato YYYY-MM-DD), opcionalmente filtrando por nombre de salón.",
    )
    async def consultar_disponibilidad(
        fecha_inicio: str,
        fecha_fin: str,
        salon_nombre: Optional[str] = None,
    ) -> tuple[str, dict[str, Any] | None]:
        result = await toolkit.consultar_disponibilidad(
            fecha_inicio=fecha_inicio,
            fecha_fin=fecha_fin,
            salon_nombre=salon_nombre,
        )
        return result["llm_summary"], result["ui_event"]

    @tool(
        response_format="content_and_artifact",
        description="Lista y cotiza paquetes de eventos. Todos los filtros son opcionales: cantidad_personas, presupuesto_max, fecha_evento (YYYY-MM-DD), salon_nombre y paquete_nombre (para mostrar un paquete específico).",
    )
    async def buscar_paquetes(
        cantidad_personas: Optional[int] = None,
        presupuesto_max: Optional[float] = None,
        fecha_evento: Optional[str] = None,
        salon_nombre: Optional[str] = None,
        paquete_nombre: Optional[str] = None,
    ) -> tuple[str, dict[str, Any] | None]:
        result = await toolkit.buscar_paquetes(
            cantidad_personas=cantidad_personas,
            presupuesto_max=presupuesto_max,
            fecha_evento=fecha_evento,
            salon_nombre=salon_nombre,
            paquete_nombre=paquete_nombre,
        )
        return result["llm_summary"], result["ui_event"]

    @tool(
        response_format="content_and_artifact",
        description="Muestra la galería fotográfica de un salón específico o de todos. Categorías válidas: 'salon' (fotos propias del local), 'materiales', 'decoracion' o 'montaje'.",
    )
    async def mostrar_galeria(
        salon_nombre: Optional[str] = None,
        categoria: str = "salon",
    ) -> tuple[str, dict[str, Any] | None]:
        result = await toolkit.mostrar_galeria(
            salon_nombre=salon_nombre,
            categoria=categoria,
        )
        return result["llm_summary"], result["ui_event"]

    @tool(
        response_format="content_and_artifact",
        description="Obtiene ficha completa, capacidades, horarios, tarifas extra, fotos, paquetes disponibles y descripción destacada de un salón específico. paquete_nombre y personas son opcionales.",
    )
    async def obtener_detalle_completo(
        salon_nombre: str,
        paquete_nombre: Optional[str] = None,
        personas: Optional[int] = None,
    ) -> tuple[str, dict[str, Any] | None]:
        result = await toolkit.obtener_detalle_completo(
            salon_nombre=salon_nombre,
            paquete_nombre=paquete_nombre,
            personas=personas,
        )
        return result["llm_summary"], result["ui_event"]

    @tool(
        response_format="content_and_artifact",
        description="Muestra el mapa interactivo, direcciones, coordenadas y horarios de atención de todas las sucursales o de un salón/sucursal específico (ej. 'Elianne 1' o 'Centro').",
    )
    async def obtener_ubicacion(
        sucursal: Optional[str] = None,
    ) -> tuple[str, dict[str, Any] | None]:
        result = await toolkit.obtener_ubicacion(sucursal=sucursal)
        return result["llm_summary"], result["ui_event"]

    @tool(
        response_format="content_and_artifact",
        description="Consulta políticas de reserva, anticipos, cancelaciones, reglamento interno (música, catering, parqueo) y preguntas frecuentes.",
    )
    async def consultar_politicas_y_faq(
        pregunta: str,
        salon_id: Optional[str] = None,
    ) -> tuple[str, dict[str, Any] | None]:
        result = await toolkit.consultar_politicas_y_faq(
            pregunta=pregunta,
            salon_id=salon_id,
        )
        return result["llm_summary"], result["ui_event"]

    return [
        listar_salones,
        consultar_disponibilidad,
        buscar_paquetes,
        mostrar_galeria,
        obtener_detalle_completo,
        obtener_ubicacion,
        consultar_politicas_y_faq,
    ]

