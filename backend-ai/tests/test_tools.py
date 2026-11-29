from __future__ import annotations

from app.agent.tools import ToolKit, build_langchain_tools
from app.services.reservations_client import ReservationsClient
from tests.conftest import FakeRagService, PKG_2_ID, VENUE_1_ID


async def test_toolkit_all_views(
    reservations_client: ReservationsClient,
    fake_rag: FakeRagService,
) -> None:
    toolkit = ToolKit(client=reservations_client, rag=fake_rag)

    res_home = await toolkit.listar_salones()
    assert res_home["ui_event"]["view"] == "HOME_RACK"
    assert len(res_home["ui_event"]["payload"]["venues"]) == 2

    res_avail = await toolkit.consultar_disponibilidad(
        fecha_inicio="2026-12-19",
        fecha_fin="2026-12-20",
        salon_nombre="elianne 1",
    )
    assert res_avail["ui_event"]["view"] == "AVAILABILITY_TABLE"
    assert res_avail["ui_event"]["payload"]["venue"]["id"] == VENUE_1_ID
    assert len(res_avail["ui_event"]["payload"]["days"]) == 2

    res_pkg = await toolkit.buscar_paquetes(cantidad_personas=100, presupuesto_max=35000)
    assert res_pkg["ui_event"]["view"] == "PACKAGES_COMPARISON"
    assert res_pkg["ui_event"]["payload"]["guests"] == 100
    assert len(res_pkg["ui_event"]["payload"]["packages"]) >= 1

    res_gallery = await toolkit.mostrar_galeria(salon_nombre="Elianne 2", categoria="salon")
    assert res_gallery["ui_event"]["view"] == "PHOTO_GALLERY"
    assert res_gallery["ui_event"]["payload"]["category"] == "salon"
    assert len(res_gallery["ui_event"]["payload"]["photos"]) >= 1

    res_detail = await toolkit.obtener_detalle_completo(
        salon_nombre="Elianne 1",
        paquete_nombre="Oro",
        personas=100,
    )
    assert res_detail["ui_event"]["view"] == "VENUE_AND_PACKAGE"
    assert res_detail["ui_event"]["payload"]["package"]["id"] == PKG_2_ID
    assert len(res_detail["ui_event"]["payload"]["highlights"]) >= 1

    res_loc = await toolkit.obtener_ubicacion(sucursal="Equipetrol")
    assert res_loc["ui_event"]["view"] == "LOCATION_MAP"
    assert len(res_loc["ui_event"]["payload"]["locations"]) == 1

    res_rag = await toolkit.consultar_politicas_y_faq("¿Cuál es el anticipo?")
    assert res_rag["ui_event"] is None
    assert "30%" in res_rag["llm_summary"]


async def test_toolkit_unknown_venue_and_unavailable_rag(
    reservations_client: ReservationsClient,
) -> None:
    toolkit = ToolKit(client=reservations_client, rag=FakeRagService(available=False))

    unknown = await toolkit.consultar_disponibilidad(
        fecha_inicio="2026-12-01",
        fecha_fin="2026-12-02",
        salon_nombre="Salón Fantasma",
    )
    assert unknown["ui_event"] is None
    assert "Elianne 1" in unknown["llm_summary"]

    rag_off = await toolkit.consultar_politicas_y_faq("¿Permiten música?")
    assert rag_off["ui_event"] is None
    assert "no está disponible" in rag_off["llm_summary"].lower()


async def test_toolkit_home_queries_without_optional_params(
    reservations_client: ReservationsClient,
) -> None:
    toolkit = ToolKit(client=reservations_client, rag=FakeRagService(available=False))

    details = await toolkit.obtener_detalle_completo(salon_nombre="Salón Elianne 1")
    assert details["ui_event"]["view"] == "VENUE_AND_PACKAGE"
    assert details["ui_event"]["payload"]["venue"]["id"] == VENUE_1_ID
    assert details["ui_event"]["payload"]["guests"] == 0
    assert len(details["ui_event"]["payload"]["highlights"]) >= 1
    assert "1,500" in details["llm_summary"]

    loc = await toolkit.obtener_ubicacion(sucursal="Salón Elianne 1")
    assert loc["ui_event"]["view"] == "LOCATION_MAP"
    assert len(loc["ui_event"]["payload"]["locations"]) == 1
    assert loc["ui_event"]["payload"]["locations"][0]["id"] == VENUE_1_ID

    pkgs_all = await toolkit.buscar_paquetes()
    assert pkgs_all["ui_event"]["view"] == "PACKAGES_COMPARISON"
    assert len(pkgs_all["ui_event"]["payload"]["packages"]) >= 2

    pkgs_venue = await toolkit.buscar_paquetes(salon_nombre="Elianne 1")
    assert pkgs_venue["ui_event"]["view"] == "PACKAGES_COMPARISON"
    assert pkgs_venue["ui_event"]["payload"]["venue"]["id"] == VENUE_1_ID
    assert all(p["venue_id"] == VENUE_1_ID for p in pkgs_venue["ui_event"]["payload"]["packages"])

    gallery = await toolkit.mostrar_galeria(salon_nombre="Elianne 1", categoria="salon")
    assert gallery["ui_event"]["view"] == "PHOTO_GALLERY"
    urls = [p["url_imagen"] for p in gallery["ui_event"]["payload"]["photos"]]
    assert len(urls) == 2
    assert any("elianne1.jpg" in u for u in urls)
    assert any("galeria-1.jpg" in u for u in urls)


async def test_toolkit_execute_and_langchain_tools(
    reservations_client: ReservationsClient,
    fake_rag: FakeRagService,
) -> None:
    toolkit = ToolKit(client=reservations_client, rag=fake_rag)
    exec_res = await toolkit.execute("listar_salones", {})
    assert exec_res["ui_event"]["view"] == "HOME_RACK"

    lc_tools = build_langchain_tools(toolkit)
    assert len(lc_tools) == 7

    by_name = {t.name: t for t in lc_tools}
    tool_msg = await by_name["listar_salones"].ainvoke(
        {"name": "listar_salones", "args": {}, "id": "call_1", "type": "tool_call"}
    )
    assert "Elianne 1" in tool_msg.content
    assert tool_msg.artifact["view"] == "HOME_RACK"

