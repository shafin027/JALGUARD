const BDT_OFFSET_MS = 6 * 60 * 60 * 1000;

export function formatUtcShort(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const mm = String(date.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(date.getUTCDate()).padStart(2, "0");
  const hh = String(date.getUTCHours()).padStart(2, "0");
  const min = String(date.getUTCMinutes()).padStart(2, "0");
  return `${mm}-${dd} ${hh}:${min}Z`;
}

export function formatBdtShort(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const bdt = new Date(date.getTime() + BDT_OFFSET_MS);
  const mm = String(bdt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(bdt.getUTCDate()).padStart(2, "0");
  const hh = String(bdt.getUTCHours()).padStart(2, "0");
  const min = String(bdt.getUTCMinutes()).padStart(2, "0");
  return `${mm}-${dd} ${hh}:${min} BDT`;
}

export function formatDualTimestamp(iso: string): string {
  return `${formatUtcShort(iso)} (${formatBdtShort(iso)})`;
}

export function minutesBetween(aIso: string, bIso: string): number {
  const a = Date.parse(aIso);
  const b = Date.parse(bIso);
  if (Number.isNaN(a) || Number.isNaN(b)) return Number.POSITIVE_INFINITY;
  return Math.abs(b - a) / 60_000;
}

export function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}
