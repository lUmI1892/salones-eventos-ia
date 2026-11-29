from __future__ import annotations

import asyncio
import time
from datetime import date, datetime, timedelta
from typing import Any
from zoneinfo import ZoneInfo

import httpx

from app.services.reservations.mappers import extract_origin


class ReservationsAPIError(Exception):
    def __init__(self, message: str, status_code: int | None = None) -> None:
        super().__init__(message)
        self.status_code = status_code


class ReservationsHttpBase:
    def __init__(
        self,
        base_url: str,
        api_key: str = "",
        email: str | None = None,
        password: str | None = None,
        timezone_name: str = "America/La_Paz",
        timeout: float = 5.0,
        cache_ttl: int = 60,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self._base_url = base_url.rstrip("/")
        self._origin = extract_origin(self._base_url)
        self._api_key = api_key
        self._email = email
        self._password = password
        self._timezone_name = timezone_name
        self._cache_ttl = max(0, cache_ttl)
        self._cache: dict[str, tuple[float, Any]] = {}
        self._access_token: str | None = None
        self._auth_lock = asyncio.Lock()
        self._client = httpx.AsyncClient(
            base_url=self._base_url,
            timeout=timeout,
            transport=transport,
        )

    def _get_cached(self, key: str) -> Any | None:
        if self._cache_ttl <= 0:
            return None
        entry = self._cache.get(key)
        if not entry:
            return None
        expires_at, value = entry
        if time.monotonic() >= expires_at:
            self._cache.pop(key, None)
            return None
        return value

    def _set_cached(self, key: str, value: Any) -> None:
        if self._cache_ttl <= 0:
            return
        self._cache[key] = (time.monotonic() + self._cache_ttl, value)

    def clear_cache(self) -> None:
        self._cache.clear()

    def _tz_offset_str(self, target_date: date) -> str:
        try:
            tz = ZoneInfo(self._timezone_name)
        except Exception:
            tz = ZoneInfo("America/La_Paz")
        dt = datetime(target_date.year, target_date.month, target_date.day, 12, 0, tzinfo=tz)
        offset = dt.strftime("%z")
        if len(offset) == 5:
            return f"{offset[:3]}:{offset[3:]}"
        return "-04:00"

    def _default_quote_date(self) -> str:
        try:
            tz = ZoneInfo(self._timezone_name)
        except Exception:
            tz = ZoneInfo("America/La_Paz")
        today = datetime.now(tz).date()
        days_until_saturday = (5 - today.weekday()) % 7 or 7
        return (today + timedelta(days=days_until_saturday)).isoformat()

    async def _ensure_token(self, force_refresh: bool = False) -> str | None:
        if not self._email or not self._password:
            return None
        if self._access_token and not force_refresh:
            return self._access_token
        async with self._auth_lock:
            if self._access_token and not force_refresh:
                return self._access_token
            data = await self.login(self._email, self._password)
            self._access_token = data.get("accessToken")
            return self._access_token

    async def _request(
        self,
        method: str,
        path: str,
        params: dict[str, Any] | None = None,
        json_body: dict[str, Any] | None = None,
        use_auth: bool = False,
        _retried_auth: bool = False,
    ) -> tuple[Any, dict[str, Any] | None]:
        clean_params = {k: v for k, v in (params or {}).items() if v is not None}
        headers: dict[str, str] = {}
        if use_auth or self._access_token:
            token = await self._ensure_token()
            if token:
                headers["Authorization"] = f"Bearer {token}"

        try:
            response = await self._client.request(
                method,
                path,
                params=clean_params or None,
                json=json_body,
                headers=headers or None,
            )
        except httpx.HTTPError as exc:
            raise ReservationsAPIError(
                f"Error de red al consultar {path}: {exc}"
            ) from exc

        if response.status_code == 401 and not _retried_auth and self._email and self._password:
            self._access_token = None
            await self._ensure_token(force_refresh=True)
            return await self._request(
                method,
                path,
                params=params,
                json_body=json_body,
                use_auth=True,
                _retried_auth=True,
            )

        if response.status_code >= 400:
            detail = response.text[:300]
            raise ReservationsAPIError(
                f"El sistema de reservas respondió HTTP {response.status_code} en {path}: {detail}",
                status_code=response.status_code,
            )

        try:
            payload = response.json()
        except ValueError as exc:
            raise ReservationsAPIError(
                f"Respuesta JSON inválida del sistema de reservas en {path}"
            ) from exc

        if isinstance(payload, dict) and "success" in payload and "data" in payload:
            return payload["data"], payload.get("meta")
        return payload, None

    async def _get(
        self,
        path: str,
        params: dict[str, Any] | None = None,
        use_auth: bool = False,
    ) -> Any:
        data, _ = await self._request("GET", path, params=params, use_auth=use_auth)
        return data

    async def _post(
        self,
        path: str,
        json_body: dict[str, Any],
        use_auth: bool = False,
    ) -> Any:
        data, _ = await self._request("POST", path, json_body=json_body, use_auth=use_auth)
        return data

    async def _get_all_pages(
        self,
        path: str,
        params: dict[str, Any] | None = None,
        limit: int = 100,
        use_auth: bool = False,
    ) -> list[dict[str, Any]]:
        results: list[dict[str, Any]] = []
        page = 1
        while page <= 20:
            query = {**(params or {}), "page": page, "limit": limit}
            data, meta = await self._request("GET", path, params=query, use_auth=use_auth)
            if isinstance(data, list):
                results.extend(data)
            if not meta or not meta.get("hasNextPage"):
                break
            page += 1
        return results

    async def health_check(self) -> dict[str, Any]:
        return await self._get("/health")

    async def login(self, email: str, password: str) -> dict[str, Any]:
        try:
            response = await self._client.post(
                "/auth/login",
                json={"email": email, "password": password},
            )
        except httpx.HTTPError as exc:
            raise ReservationsAPIError(f"Error de red al autenticar en /auth/login: {exc}") from exc
        if response.status_code >= 400:
            raise ReservationsAPIError(
                f"Error de autenticación HTTP {response.status_code}: {response.text[:300]}",
                status_code=response.status_code,
            )
        payload = response.json()
        data = payload.get("data", payload) if isinstance(payload, dict) else payload
        if isinstance(data, dict) and data.get("accessToken"):
            self._access_token = data["accessToken"]
        return data

    async def aclose(self) -> None:
        await self._client.aclose()

