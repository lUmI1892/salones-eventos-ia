import L from "leaflet";
import type { Venue } from "@/types/events";

export function hasValidCoords(loc: Venue): boolean {
  return (
    Number.isFinite(loc.lat) &&
    Number.isFinite(loc.lng) &&
    (loc.lat !== 0 || loc.lng !== 0)
  );
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function createSalonMarkerIcon(
  nombre: string,
  isFocused: boolean,
  isDark: boolean
): L.DivIcon {
  const bg = isFocused
    ? "#f59e0b"
    : isDark
      ? "#18181b"
      : "#0f172a";
  const border = isFocused
    ? "#fef3c7"
    : isDark
      ? "#e4e4e7"
      : "#ffffff";
  const iconColor = isFocused ? "#18181b" : "#ffffff";
  const labelBg = isFocused
    ? "#f59e0b"
    : isDark
      ? "rgba(24,24,27,0.92)"
      : "rgba(255,255,255,0.95)";
  const labelText = isFocused
    ? "#18181b"
    : isDark
      ? "#fafafa"
      : "#0f172a";
  const labelBorder = isFocused
    ? "#fef3c7"
    : isDark
      ? "rgba(255,255,255,0.2)"
      : "rgba(15,23,42,0.15)";
  const scale = isFocused ? "scale(1.08)" : "scale(1)";

  const html = `
    <div style="width:180px;display:flex;flex-direction:column;align-items:center;transform:${scale};transform-origin:bottom center;transition:transform 180ms ease;pointer-events:auto;">
      <div style="margin-bottom:4px;max-width:176px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:2px 8px;border-radius:9999px;background:${labelBg};color:${labelText};border:1px solid ${labelBorder};font-size:11px;font-weight:600;line-height:1.35;box-shadow:0 3px 10px rgba(0,0,0,0.28);">
        ${escapeHtml(nombre)}
      </div>
      <div style="width:36px;height:36px;border-radius:11px;background:${bg};border:2px solid ${border};box-shadow:0 6px 16px rgba(0,0,0,0.35);display:flex;align-items:center;justify-content:center;color:${iconColor};">
        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M3 21h18" />
          <path d="M5 21V9l7-5 7 5v12" />
          <path d="M9 21v-6a3 3 0 0 1 6 0v6" />
          <path d="M12 7v2" />
        </svg>
      </div>
      <div style="width:10px;height:10px;background:${bg};border-right:2px solid ${border};border-bottom:2px solid ${border};transform:rotate(45deg);margin-top:-6px;"></div>
    </div>
  `;

  return L.divIcon({
    className: "salon-map-pin",
    html,
    iconSize: [180, 68],
    iconAnchor: [90, 68],
    popupAnchor: [0, -64],
  });
}
