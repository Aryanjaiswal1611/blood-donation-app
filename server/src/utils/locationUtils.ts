/**
 * Location utilities for the Blood Donation Platform
 * Implements Haversine formula for distance calculations and location privacy controls
 */

export interface Coordinates {
  longitude: number;
  latitude: number;
}

export interface LocationWithDistance {
  coordinates: Coordinates;
  distance: number; // in kilometers
}

export interface LocationPrivacySettings {
  visibilityRadius: number; // in kilometers
  showExactLocation: boolean;
  allowCityBasedMatching: boolean;
}

/**
 * Calculate distance between two points using the Haversine formula
 * This is the most accurate method for calculating distances on Earth's surface
 *
 * @param point1 First coordinate point
 * @param point2 Second coordinate point
 * @returns Distance in kilometers
 */
export function calculateHaversineDistance(
  point1: Coordinates,
  point2: Coordinates
): number {
  const R = 6371; // Earth's radius in kilometers

  // Convert degrees to radians
  const lat1Rad = toRadians(point1.latitude);
  const lat2Rad = toRadians(point2.latitude);
  const deltaLatRad = toRadians(point2.latitude - point1.latitude);
  const deltaLonRad = toRadians(point2.longitude - point1.longitude);

  // Haversine formula
  const a =
    Math.sin(deltaLatRad / 2) * Math.sin(deltaLatRad / 2) +
    Math.cos(lat1Rad) *
      Math.cos(lat2Rad) *
      Math.sin(deltaLonRad / 2) *
      Math.sin(deltaLonRad / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  const distance = R * c;

  // Round to 2 decimal places
  return Math.round(distance * 100) / 100;
}

/**
 * Convert degrees to radians
 */
function toRadians(degrees: number): number {
  return degrees * (Math.PI / 180);
}

/**
 * Convert radians to degrees
 */
function toDegrees(radians: number): number {
  return radians * (180 / Math.PI);
}

/**
 * Check if a point is within a given radius of another point
 */
export function isWithinRadius(
  center: Coordinates,
  point: Coordinates,
  radiusKm: number
): boolean {
  const distance = calculateHaversineDistance(center, point);
  return distance <= radiusKm;
}

/**
 * Get all points within a specified radius, sorted by distance
 */
export function getPointsWithinRadius<T extends { coordinates: Coordinates }>(
  center: Coordinates,
  points: T[],
  radiusKm: number
): Array<T & { distance: number }> {
  return points
    .map(point => ({
      ...point,
      distance: calculateHaversineDistance(center, point.coordinates),
    }))
    .filter(point => point.distance <= radiusKm)
    .sort((a, b) => a.distance - b.distance);
}

/**
 * Create a bounding box for MongoDB geospatial queries
 * This is more efficient than using $geoWithin for large datasets
 */
export function createBoundingBox(
  center: Coordinates,
  radiusKm: number
): {
  minLat: number;
  maxLat: number;
  minLon: number;
  maxLon: number;
} {
  const R = 6371; // Earth's radius in kilometers

  // Calculate angular distance
  const angularDistance = radiusKm / R;

  const centerLatRad = toRadians(center.latitude);
  const centerLonRad = toRadians(center.longitude);

  // Calculate bounding box
  const minLat = toDegrees(centerLatRad - angularDistance);
  const maxLat = toDegrees(centerLatRad + angularDistance);

  const deltaLon = Math.asin(
    Math.sin(angularDistance) / Math.cos(centerLatRad)
  );
  const minLon = toDegrees(centerLonRad - deltaLon);
  const maxLon = toDegrees(centerLonRad + deltaLon);

  return {
    minLat: Math.max(minLat, -90),
    maxLat: Math.min(maxLat, 90),
    minLon: Math.max(minLon, -180),
    maxLon: Math.min(maxLon, 180),
  };
}

/**
 * Encrypt coordinates for privacy using AES-256-GCM
 * Implements requirement 7.5: AES-256 encryption for location data
 */
export function encryptCoordinates(
  coordinates: Coordinates,
  key?: string
): string {
  const { encryptCoordinates: encrypt } = require('./encryption');
  const encrypted = encrypt(coordinates.latitude, coordinates.longitude, key);
  // Return as JSON string for storage
  return JSON.stringify(encrypted);
}

/**
 * Decrypt coordinates using AES-256-GCM
 */
export function decryptCoordinates(
  encryptedData: string,
  key?: string
): Coordinates {
  const { decryptCoordinates: decrypt } = require('./encryption');
  const parsed = JSON.parse(encryptedData);
  return decrypt(parsed, key);
}

/**
 * Validate coordinates
 */
export function validateCoordinates(coordinates: Coordinates): boolean {
  return (
    typeof coordinates.latitude === 'number' &&
    typeof coordinates.longitude === 'number' &&
    coordinates.latitude >= -90 &&
    coordinates.latitude <= 90 &&
    coordinates.longitude >= -180 &&
    coordinates.longitude <= 180
  );
}

/**
 * Generate approximate coordinates for city-based matching
 * This adds some randomness to protect exact location privacy
 */
export function generateCityApproximateCoordinates(
  cityCenter: Coordinates,
  radiusKm: number = 5
): Coordinates {
  const R = 6371; // Earth's radius in kilometers

  // Generate random distance and bearing
  const randomDistance = Math.random() * radiusKm;
  const randomBearing = Math.random() * 2 * Math.PI;

  const centerLatRad = toRadians(cityCenter.latitude);
  const centerLonRad = toRadians(cityCenter.longitude);

  const angularDistance = randomDistance / R;

  const newLatRad = Math.asin(
    Math.sin(centerLatRad) * Math.cos(angularDistance) +
      Math.cos(centerLatRad) *
        Math.sin(angularDistance) *
        Math.cos(randomBearing)
  );

  const newLonRad =
    centerLonRad +
    Math.atan2(
      Math.sin(randomBearing) *
        Math.sin(angularDistance) *
        Math.cos(centerLatRad),
      Math.cos(angularDistance) - Math.sin(centerLatRad) * Math.sin(newLatRad)
    );

  return {
    latitude: toDegrees(newLatRad),
    longitude: toDegrees(newLonRad),
  };
}

/**
 * Get city center coordinates (simplified - in production, use a geocoding service)
 */
export function getCityCenterCoordinates(
  city: string,
  state: string
): Coordinates | null {
  // Simplified city coordinates mapping
  // In production, use a proper geocoding service like Google Maps API
  const cityCoordinates: Record<string, Coordinates> = {
    'new york,ny': { latitude: 40.7128, longitude: -74.006 },
    'los angeles,ca': { latitude: 34.0522, longitude: -118.2437 },
    'chicago,il': { latitude: 41.8781, longitude: -87.6298 },
    'houston,tx': { latitude: 29.7604, longitude: -95.3698 },
    'phoenix,az': { latitude: 33.4484, longitude: -112.074 },
    'philadelphia,pa': { latitude: 39.9526, longitude: -75.1652 },
    'san antonio,tx': { latitude: 29.4241, longitude: -98.4936 },
    'san diego,ca': { latitude: 32.7157, longitude: -117.1611 },
    'dallas,tx': { latitude: 32.7767, longitude: -96.797 },
    'san jose,ca': { latitude: 37.3382, longitude: -121.8863 },
  };

  const key = `${city.toLowerCase()},${state.toLowerCase()}`;
  return cityCoordinates[key] || null;
}

/**
 * Calculate bearing between two points
 */
export function calculateBearing(from: Coordinates, to: Coordinates): number {
  const fromLatRad = toRadians(from.latitude);
  const fromLonRad = toRadians(from.longitude);
  const toLatRad = toRadians(to.latitude);
  const toLonRad = toRadians(to.longitude);

  const deltaLon = toLonRad - fromLonRad;

  const y = Math.sin(deltaLon) * Math.cos(toLatRad);
  const x =
    Math.cos(fromLatRad) * Math.sin(toLatRad) -
    Math.sin(fromLatRad) * Math.cos(toLatRad) * Math.cos(deltaLon);

  const bearingRad = Math.atan2(y, x);
  const bearingDeg = toDegrees(bearingRad);

  return (bearingDeg + 360) % 360; // Normalize to 0-360 degrees
}

/**
 * Format distance for display
 */
export function formatDistance(distanceKm: number): string {
  if (distanceKm < 1) {
    return `${Math.round(distanceKm * 1000)}m`;
  } else if (distanceKm < 10) {
    return `${distanceKm.toFixed(1)}km`;
  } else {
    return `${Math.round(distanceKm)}km`;
  }
}
