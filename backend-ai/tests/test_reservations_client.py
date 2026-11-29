from __future__ import annotations

import httpx
import pytest

from app.services.reservations_client import ReservationsAPIError, ReservationsClient
from tests.conftest import MIBACK_TEST_APP, VENUE_1_ID, VENUE_2_ID


async def test_get_venues_and_cache(reservations_client: ReservationsClient) -> None:
    venues = await reservations_client.get_venues()
    assert len(venues) == 2
    assert venues[0]["id"] == VENUE_1_ID
    assert venues[0]["nombre"] == "Elianne 1"
    assert venues[0]["foto_portada"] == "http://miback/api/v1/files/venues/elianne1.jpg"
    assert "venues" in reservations_client._cache

    cached_copy = list(venues)
    reservations_client._set_cached("venues", cached_copy[:1])
    second_read = await reservations_client.get_venues()
    assert len(second_read) == 1


async def test_endpoints_availability_packages_media_knowledge(
    reservations_client: ReservationsClient,
) -> None:
    availability = await reservations_client.get_availability(
        venue_id=VENUE_1_ID,
        date_from="2026-12-19",
        date_to="2026-12-20",
    )
    assert len(availability) == 2
    assert all(day["venue_id"] == VENUE_1_ID for day in availability)
    day_19 = availability[0]
    noche_19 = next(b for b in day_19["bloques"] if b["turno"] == "noche")
    manana_19 = next(b for b in day_19["bloques"] if b["turno"] == "mañana")
    assert noche_19["estado"] == "ocupado"
    assert manana_19["estado"] == "libre"

    packages = await reservations_client.get_packages(guests=100, max_budget=30000)
    assert len(packages) >= 1
    assert all(pkg["precio_calculado"] <= 30000 for pkg in packages)
    assert all(pkg["moneda"] == "BOB" for pkg in packages)
    assert all(pkg["personas_min"] <= 100 <= pkg["personas_max"] for pkg in packages)

    media = await reservations_client.get_media(venue_id=VENUE_2_ID, category="decoracion")
    assert len(media) >= 1
    assert all(item["categoria"] == "decoracion" for item in media)

    knowledge = await reservations_client.get_knowledge()
    assert len(knowledge) >= 4
    assert any(doc["salon_id"] == VENUE_1_ID for doc in knowledge)


async def test_jwt_login_and_invalid_credentials() -> None:
    client = ReservationsClient(
        base_url="http://miback/api/v1",
        email="ana.ventas@elianne.bo",
        password="Elianne2026!",
        transport=httpx.ASGITransport(app=MIBACK_TEST_APP),
    )
    try:
        res = await client._get("/protected-check", use_auth=True)
        assert res == {"ok": True}
    finally:
        await client.aclose()

    bad_client = ReservationsClient(
        base_url="http://miback/api/v1",
        email="ana.ventas@elianne.bo",
        password="wrong",
        transport=httpx.ASGITransport(app=MIBACK_TEST_APP),
    )
    try:
        with pytest.raises(ReservationsAPIError) as exc_info:
            await bad_client._get("/protected-check", use_auth=True)
        assert exc_info.value.status_code == 401
    finally:
        await bad_client.aclose()


async def test_find_venue_fuzzy_accents(reservations_client: ReservationsClient) -> None:
    v1 = await reservations_client.find_venue("elianne 1")
    assert v1 is not None and v1["id"] == VENUE_1_ID

    v2 = await reservations_client.find_venue("Elianne 2")
    assert v2 is not None and v2["id"] == VENUE_2_ID

    missing = await reservations_client.find_venue("Salón Inexistente XYZ")
    assert missing is None

