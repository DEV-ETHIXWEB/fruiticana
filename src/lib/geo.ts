/** Great-circle distance in km. */
export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export const formatKm = (km: number) => (km < 1 ? `${Math.round(km * 1000)} m` : `${km < 10 ? km.toFixed(1) : Math.round(km)} km`);

/**
 * A full postal code, the only kind worth geocoding. OpenStreetMap holds Canadian postal
 * codes one full code at a time, with nothing for a bare area like "V3W", so asking it to
 * place one always comes back empty: the shopper typed something real and was told it could
 * not be found. An area code is matched against the stores' own postal codes instead, which
 * is both reliable and what they meant (type "V3W" and the Surrey stores come up).
 */
export const POSTAL_FULL_RE = /^[ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTV-Z]\s?\d[ABCEGHJ-NPRSTV-Z]\d$/i;
