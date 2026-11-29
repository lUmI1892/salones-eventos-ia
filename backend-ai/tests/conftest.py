from __future__ import annotations

from typing import Any

import httpx
import pytest
from fastapi import FastAPI, Header, HTTPException, Query
from pydantic import BaseModel

from app.core.config import Settings
from app.schemas.rag import RagSearchResult
from app.services.reservations_client import ReservationsClient

VENUE_1_ID = "40000000-0000-4000-8000-000000000001"
VENUE_2_ID = "40000000-0000-4000-8000-000000000002"
PKG_1_ID = "42000000-0000-4000-8000-000000000001"
PKG_2_ID = "42000000-0000-4000-8000-000000000002"
ITEM_1_ID = "51000000-0000-4000-8000-000000000001"
ITEM_2_ID = "51000000-0000-4000-8000-000000000002"

_VENUES = [
    {
        "id": VENUE_1_ID,
        "name": "Elianne 1",
        "slug": "elianne-1",
        "description": "Salón climatizado ideal para eventos de 50 a 120 invitados",
        "address": "Centro, Santa Cruz de la Sierra",
        "latitude": -17.783327,
        "longitude": -63.18214,
        "isActive": True,
        "isPublished": True,
        "photoUrl": "/api/v1/files/venues/elianne1.jpg",
        "photosUrls": ["/api/v1/files/venues/galeria-1.jpg"],
        "capacityMin": 50,
        "capacityMax": 120,
        "includedHours": 8,
        "extraHourRate": 1500.0,
        "maxCurfewTime": "03:00:00",
        "defaultBookingFee": 2500.0,
        "defaultSecurityDeposit": 1000.0,
        "freeCorkage": True,
    },
    {
        "id": VENUE_2_ID,
        "name": "Elianne 2",
        "slug": "elianne-2",
        "description": "Gran salón imperial para bodas y galas de 120 a 350 invitados",
        "address": "Equipetrol, Santa Cruz de la Sierra",
        "latitude": -17.765432,
        "longitude": -63.194321,
        "isActive": True,
        "isPublished": True,
        "photoUrl": "/api/v1/files/venues/elianne2.jpg",
        "photosUrls": [],
        "capacityMin": 120,
        "capacityMax": 350,
        "includedHours": 8,
        "extraHourRate": 2000.0,
        "maxCurfewTime": "03:00:00",
        "defaultBookingFee": 4000.0,
        "defaultSecurityDeposit": 2000.0,
        "freeCorkage": True,
    },
]

_PACKAGE_OVERVIEWS = [
    {
        "id": PKG_1_ID,
        "name": "Paquete Estándar Bodas",
        "slug": "paquete-estandar-bodas",
        "eventType": "WEDDING",
        "description": "Paquete clásico con cena, sillas Chiavari y mantelería",
        "includedHours": 8,
        "sections": {
            "inclusions": [
                {
                    "category": "GENERAL",
                    "label": "General",
                    "items": ["Aire acondicionado y climatización integral"],
                }
            ],
            "items": [
                {
                    "category": "EQUIPMENT",
                    "label": "Equipamiento",
                    "fixed": ["Mesa Redonda 1.80m"],
                    "choices": [],
                }
            ],
            "addons": {"included": ["Chocolates"], "optional": ["Barra caribeña"]},
            "pricingTiers": [
                {
                    "venue": "Elianne 1",
                    "conditions": [
                        {
                            "minGuests": 50,
                            "maxGuests": 120,
                            "guests": "50 - 120",
                            "days": ["Sábado"],
                            "includesHolidays": True,
                            "pricePerPerson": 255,
                            "currency": "BOB",
                        }
                    ],
                }
            ],
        },
    },
    {
        "id": PKG_2_ID,
        "name": "Paquete Oro Bodas",
        "slug": "paquete-oro-bodas",
        "eventType": "WEDDING",
        "description": "Servicio integral premium con chispa fría, champán y barra caribeña",
        "includedHours": 8,
        "sections": {
            "inclusions": [
                {
                    "category": "CATERING",
                    "label": "Catering",
                    "items": ["Cena de 3 tiempos", "Torta nupcial (3 pisos)"],
                }
            ],
            "items": [
                {
                    "category": "EQUIPMENT",
                    "label": "Equipamiento",
                    "fixed": ["Silla Tiffany Dorada"],
                    "choices": [],
                }
            ],
            "addons": {"included": ["Barra caribeña"], "optional": ["Saladitos"]},
            "pricingTiers": [
                {
                    "venue": "Elianne 1",
                    "conditions": [
                        {
                            "minGuests": 50,
                            "maxGuests": 120,
                            "guests": "50 - 120",
                            "days": ["Sábado"],
                            "includesHolidays": True,
                            "pricePerPerson": 310,
                            "currency": "BOB",
                        }
                    ],
                },
                {
                    "venue": "Elianne 2",
                    "conditions": [
                        {
                            "minGuests": 120,
                            "maxGuests": 350,
                            "guests": "120 - 350",
                            "days": ["Sábado"],
                            "includesHolidays": True,
                            "pricePerPerson": 310,
                            "currency": "BOB",
                        }
                    ],
                },
            ],
        },
    },
]

_INVENTORY_ITEMS = [
    {
        "id": ITEM_1_ID,
        "sku": "SIL-CHI-DOR",
        "name": "Silla Chiavari Dorada",
        "photoUrl": "/api/v1/files/items/chiavari-dorada.jpg",
        "photosUrls": [],
        "category": {"id": "50000000-0000-4000-8000-000000000001", "name": "Sillas", "requiresFloorPlacement": True},
        "totalWarehouseStock": 400,
        "extraUnitPrice": 15.0,
    },
    {
        "id": ITEM_2_ID,
        "sku": "DEC-ARC-FLO",
        "name": "Arco Floral Decorativo",
        "photoUrl": "/api/v1/files/items/arco-floral.jpg",
        "photosUrls": [],
        "category": {"id": "50000000-0000-4000-8000-000000000002", "name": "Decoración", "requiresFloorPlacement": True},
        "totalWarehouseStock": 10,
        "extraUnitPrice": 120.0,
    },
]


def _wrap(data: Any, meta: dict[str, Any] | None = None) -> dict[str, Any]:
    res: dict[str, Any] = {"success": True, "data": data, "timestamp": "2026-11-25T17:00:00.000Z"}
    if meta is not None:
        res["meta"] = meta
    return res


class QuoteReq(BaseModel):
    venueId: str
    packageId: str
    eventDate: str
    guestCount: int
    extraHours: int = 0
    discountAmount: float = 0.0


class LoginReq(BaseModel):
    email: str
    password: str


def _build_miback_test_app() -> FastAPI:
    app = FastAPI(title="miback Test Stub")

    @app.get("/api/v1/health")
    def health():
        return _wrap({"status": "ok", "database": "up", "uptimeSeconds": 100})

    @app.post("/api/v1/auth/login")
    def login(body: LoginReq):
        if body.email == "ana.ventas@elianne.bo" and body.password == "Elianne2026!":
            return _wrap({"accessToken": "test-jwt-token", "user": {"id": "u1", "email": body.email}})
        raise HTTPException(status_code=401, detail="Unauthorized")

    @app.get("/api/v1/venues/published")
    def venues_published(page: int = 1, limit: int = 10):
        return _wrap(
            _VENUES,
            meta={"total": len(_VENUES), "page": page, "limit": limit, "totalPages": 1, "hasNextPage": False, "hasPreviousPage": False},
        )

    @app.get("/api/v1/venues/by-slug/{slug}")
    def venue_by_slug(slug: str):
        for v in _VENUES:
            if v["slug"] == slug:
                return _wrap(v)
        raise HTTPException(status_code=404, detail="Not found")

    @app.get("/api/v1/holidays/active")
    def holidays_active():
        return _wrap(
            [{"id": "h1", "holidayDate": "2026-09-24", "name": "Efeméride Santa Cruz", "scope": "DEPARTMENTAL"}],
            meta={"total": 1, "page": 1, "limit": 10, "totalPages": 1, "hasNextPage": False, "hasPreviousPage": False},
        )

    @app.get("/api/v1/package-overview")
    def package_overview(eventType: str | None = None):
        items = _PACKAGE_OVERVIEWS
        if eventType:
            items = [p for p in items if p["eventType"] == eventType]
        return _wrap(items)

    @app.get("/api/v1/inventory-items/active")
    def inventory_items_active():
        return _wrap(
            _INVENTORY_ITEMS,
            meta={"total": len(_INVENTORY_ITEMS), "page": 1, "limit": 10, "totalPages": 1, "hasNextPage": False, "hasPreviousPage": False},
        )

    @app.get("/api/v1/availability/venue")
    def availability_venue(
        venueId: str = Query(...),
        startTime: str = Query(...),
        endTime: str = Query(...),
    ):
        venue = next((v for v in _VENUES if v["id"] == venueId), None)
        if not venue:
            raise HTTPException(status_code=404, detail="Venue not found")
        is_conflict = venueId == VENUE_1_ID and "2026-12-19T19:00" in startTime or (
            venueId == VENUE_1_ID and "2026-12-19T09:00" in startTime and "2026-12-20T03:00" in endTime
        )
        return _wrap(
            {
                "venueId": venue["id"],
                "venueName": venue["name"],
                "available": not is_conflict,
                "buffersApplied": {"setupBufferMinutes": 120, "cleanupBufferMinutes": 60},
                "conflicts": [{"id": "c1", "reservationCode": "ELN-2026-0042"}] if is_conflict else [],
            }
        )

    @app.get("/api/v1/availability/inventory")
    def availability_inventory(eventDate: str = Query(...)):
        return _wrap(
            [
                {
                    "id": ITEM_1_ID,
                    "sku": "SIL-CHI-DOR",
                    "name": "Silla Chiavari Dorada",
                    "totalWarehouseStock": 400,
                    "reservedQuantity": 80,
                    "availableQuantity": 320,
                }
            ],
            meta={"total": 1, "page": 1, "limit": 10, "totalPages": 1, "hasNextPage": False, "hasPreviousPage": False},
        )

    @app.post("/api/v1/quotes/calculate")
    def quotes_calculate(body: QuoteReq):
        venue = next((v for v in _VENUES if v["id"] == body.venueId), None)
        pkg = next((p for p in _PACKAGE_OVERVIEWS if p["id"] == body.packageId), None)
        if not venue or not pkg:
            raise HTTPException(status_code=404, detail="Not found")
        if not (venue["capacityMin"] <= body.guestCount <= venue["capacityMax"]):
            raise HTTPException(status_code=400, detail="Guest count out of range")
        price_per_person = 310.0 if pkg["id"] == PKG_2_ID else 255.0
        total = price_per_person * body.guestCount - body.discountAmount
        return _wrap(
            {
                "venue": {"id": venue["id"], "name": venue["name"]},
                "package": {"id": pkg["id"], "name": pkg["name"]},
                "eventDate": body.eventDate,
                "guestCount": body.guestCount,
                "currency": "BOB",
                "includedHours": pkg["includedHours"],
                "includedWaiters": 3,
                "pricing": {
                    "appliedPricePerPerson": price_per_person,
                    "totalEventAmount": total,
                },
                "paymentTerms": {
                    "requiredBookingFee": venue["defaultBookingFee"],
                    "securityDepositAmount": venue["defaultSecurityDeposit"],
                    "balanceDueDate": "2026-12-17",
                },
            }
        )

    @app.get("/api/v1/protected-check")
    def protected_check(authorization: str | None = Header(default=None)):
        if authorization != "Bearer test-jwt-token":
            raise HTTPException(status_code=401, detail="Unauthorized")
        return _wrap({"ok": True})

    return app


MIBACK_TEST_APP = _build_miback_test_app()


class FakeRagService:

    def __init__(self, available: bool = True) -> None:
        self.available = available

    async def search(
        self,
        query: str,
        salon_id: str | int | None = None,
        k: int = 4,
    ) -> list[RagSearchResult]:
        if not self.available:
            return []
        return [
            RagSearchResult(
                document_id="politicas_generales",
                salon_id=salon_id,
                tipo="politicas",
                titulo="Políticas de Reserva y Anticipos",
                contenido="Se requiere un anticipo del 30% para bloquear fecha y liquidar 15 días antes.",
                score=0.12,
            )
        ][:k]


@pytest.fixture
def test_settings() -> Settings:
    return Settings(
        RESERVATIONS_API_URL="http://miback/api/v1",
        INTERNAL_API_KEY="clave_secreta_compartida_entre_backends",
        GEMINI_API_KEY=None,
        OPENAI_API_KEY=None,
        CORS_ORIGINS="http://localhost:5173",
    )


@pytest.fixture
async def reservations_client() -> ReservationsClient:
    client = ReservationsClient(
        base_url="http://miback/api/v1",
        timeout=5.0,
        cache_ttl=60,
        transport=httpx.ASGITransport(app=MIBACK_TEST_APP),
    )
    yield client
    await client.aclose()


@pytest.fixture
def fake_rag() -> FakeRagService:
    return FakeRagService(available=True)

