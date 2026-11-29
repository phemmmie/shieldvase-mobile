// Web parity: src/utils/geoValidation.ts — checks whether a vendor's
// bizdev-captured onboarding coordinates are consistent with their
// self-reported registered state, using a state-centroid + distance-radius
// approximation (no geocoding service exists in this project).

export type GeoMatchStatus = 'match' | 'mismatch' | 'not_captured' | 'unsupported';

export const NIGERIA_STATE_CENTROIDS: Record<string, { lat: number; lng: number }> = {
  Abia: { lat: 5.4527, lng: 7.5248 },
  Adamawa: { lat: 9.3265, lng: 12.3984 },
  'Akwa Ibom': { lat: 5.0377, lng: 7.9128 },
  Anambra: { lat: 6.2209, lng: 7.0716 },
  Bauchi: { lat: 10.3158, lng: 9.8442 },
  Bayelsa: { lat: 4.9267, lng: 6.2676 },
  Benue: { lat: 7.3369, lng: 8.7404 },
  Borno: { lat: 11.8333, lng: 13.15 },
  'Cross River': { lat: 4.9757, lng: 8.3417 },
  Delta: { lat: 5.5333, lng: 5.75 },
  Ebonyi: { lat: 6.2649, lng: 8.0137 },
  Edo: { lat: 6.335, lng: 5.6037 },
  Ekiti: { lat: 7.7190, lng: 5.3110 },
  Enugu: { lat: 6.4413, lng: 7.4986 },
  'FCT (Abuja)': { lat: 9.0765, lng: 7.3986 },
  Gombe: { lat: 10.2897, lng: 11.1673 },
  Imo: { lat: 5.4836, lng: 7.0333 },
  Jigawa: { lat: 12.2280, lng: 9.5616 },
  Kaduna: { lat: 10.5222, lng: 7.4383 },
  Kano: { lat: 12.0022, lng: 8.5920 },
  Katsina: { lat: 12.9908, lng: 7.6018 },
  Kebbi: { lat: 12.4534, lng: 4.1996 },
  Kogi: { lat: 7.7337, lng: 6.6906 },
  Kwara: { lat: 8.5000, lng: 4.5500 },
  Lagos: { lat: 6.5244, lng: 3.3792 },
  Nasarawa: { lat: 8.5378, lng: 8.3206 },
  Niger: { lat: 9.6139, lng: 6.5569 },
  Ogun: { lat: 7.1608, lng: 3.3480 },
  Ondo: { lat: 7.2500, lng: 5.2000 },
  Osun: { lat: 7.5629, lng: 4.5200 },
  Oyo: { lat: 8.1574, lng: 3.6147 },
  Plateau: { lat: 9.2182, lng: 9.5179 },
  Rivers: { lat: 4.8156, lng: 7.0498 },
  Sokoto: { lat: 13.0059, lng: 5.2476 },
  Taraba: { lat: 8.0000, lng: 11.5000 },
  Yobe: { lat: 12.0000, lng: 11.5000 },
  Zamfara: { lat: 12.1704, lng: 6.2600 },
};

const MATCH_RADIUS_KM = 150;

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineDistanceKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const R = 6371;
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export const GEO_STATUS_BADGE: Record<GeoMatchStatus, { label: string; color: string }> = {
  match: { label: 'Match', color: '#10b981' },
  mismatch: { label: 'Mismatch', color: '#ef4444' },
  not_captured: { label: 'Not captured', color: '#6b7280' },
  unsupported: { label: 'Not verifiable', color: '#6b7280' },
};

export type GeoConfidence = 'high' | 'medium' | 'low';

export interface ReverseGeocodeApprox {
  state: string | null;
  country: string | null;
  confidence: GeoConfidence;
  distanceKm: number;
}

const CONFIDENCE_HIGH_KM = 50;
const CONFIDENCE_MEDIUM_KM = 150;
const OUTSIDE_NIGERIA_KM = 400;

/** Best-effort "what state is this point in" from raw lat/long alone. */
export function reverseGeocodeApprox(latitude: number, longitude: number): ReverseGeocodeApprox {
  let nearestState: string | null = null;
  let nearestKm = Infinity;
  for (const [state, centroid] of Object.entries(NIGERIA_STATE_CENTROIDS)) {
    const d = haversineDistanceKm(centroid, { lat: latitude, lng: longitude });
    if (d < nearestKm) {
      nearestKm = d;
      nearestState = state;
    }
  }

  if (nearestKm > OUTSIDE_NIGERIA_KM) {
    return { state: null, country: null, confidence: 'low', distanceKm: Math.round(nearestKm) };
  }

  const confidence: GeoConfidence =
    nearestKm <= CONFIDENCE_HIGH_KM ? 'high' : nearestKm <= CONFIDENCE_MEDIUM_KM ? 'medium' : 'low';

  return { state: nearestState, country: 'Nigeria', confidence, distanceKm: Math.round(nearestKm) };
}

export const GEO_CONFIDENCE_BADGE: Record<GeoConfidence, { label: string; color: string }> = {
  high: { label: 'High confidence', color: '#10b981' },
  medium: { label: 'Medium confidence', color: '#f59e0b' },
  low: { label: 'Low confidence', color: '#6b7280' },
};

export interface VendorGeoInput {
  country: string | null;
  state: string | null;
  latitude: number | null;
  longitude: number | null;
}

export interface VendorGeoResult {
  status: GeoMatchStatus;
  distanceKm: number | null;
}

/**
 * 'not_captured'  — no lat/long saved for this vendor.
 * 'unsupported'   — lat/long exists but the vendor's country/state isn't
 *                   Nigeria (or an unrecognized state name).
 * 'match'         — within MATCH_RADIUS_KM of the claimed state's centroid.
 * 'mismatch'      — outside that radius — worth an admin's attention.
 */
export function checkVendorGeoMatch(input: VendorGeoInput): VendorGeoResult {
  const { country, state, latitude, longitude } = input;

  if (latitude == null || longitude == null) {
    return { status: 'not_captured', distanceKm: null };
  }

  const isNigeria = (country || '').trim().toLowerCase() === 'nigeria';
  const centroid = state ? NIGERIA_STATE_CENTROIDS[state] : undefined;
  if (!isNigeria || !centroid) {
    return { status: 'unsupported', distanceKm: null };
  }

  const distanceKm = haversineDistanceKm(centroid, { lat: latitude, lng: longitude });
  return {
    status: distanceKm <= MATCH_RADIUS_KM ? 'match' : 'mismatch',
    distanceKm: Math.round(distanceKm),
  };
}
