export interface GeoPoint {
  type: 'Point';
  coordinates: [number, number]; // [lng, lat]
}

export function createGeoPoint(lat: number, lng: number): GeoPoint {
  return {
    type: 'Point',
    coordinates: [Number(lng.toFixed(6)), Number(lat.toFixed(6))]
  };
}

/**
 * Generalizes exact coordinates to protect reporter privacy and obscure sensitive locations.
 * Snaps to the center of a grid cell (~275m for standard, ~550m for sensitive locations).
 * This ensures public APIs never return exact home/driveway coordinates.
 */
export function generalizeCoordinates(
  lat: number,
  lng: number,
  isSensitive = false
): { point: GeoPoint; approximateRadiusMeters: number } {
  const step = isSensitive ? 0.005 : 0.0025;
  const snapCenter = (val: number) => Math.floor(val / step) * step + step / 2;

  const generalizedLat = Number(snapCenter(lat).toFixed(5));
  const generalizedLng = Number(snapCenter(lng).toFixed(5));

  // Clamp within valid WGS84 bounds
  const clampedLat = Math.max(-89.9, Math.min(89.9, generalizedLat));
  const clampedLng = Math.max(-179.9, Math.min(179.9, generalizedLng));

  return {
    point: {
      type: 'Point',
      coordinates: [clampedLng, clampedLat]
    },
    approximateRadiusMeters: isSensitive ? 450 : 250
  };
}

/**
 * Sanitizes free-text area/approximate location strings if marked sensitive.
 */
export function sanitizePublicAreaLabel(area: string, isSensitive: boolean): string {
  const trimmed = area.trim();
  if (!isSensitive) return trimmed;
  // Remove leading house numbers (e.g., "142 Oak Street" -> "Oak Street Area")
  const withoutNumbers = trimmed.replace(/^\d+[a-zA-Z0-9-]*\s+/, '').trim();
  return withoutNumbers ? `${withoutNumbers} (generalized zone)` : 'Protected district zone';
}
