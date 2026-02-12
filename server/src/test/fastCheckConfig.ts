/**
 * Fast-Check Configuration for Property-Based Testing
 *
 * Provides custom arbitraries and configuration for healthcare-specific property-based tests
 */

import * as fc from 'fast-check';
import { BloodGroup } from '../models/DonorProfile';

/**
 * Default configuration for property-based tests
 * Healthcare-critical system requires extensive testing
 */
export const PBT_CONFIG = {
  numRuns: 100, // Reduced for faster test execution
  verbose: false,
  endOnFailure: false, // Continue to find all failures
};

/**
 * Arbitrary for blood groups
 */
export const bloodGroupArbitrary = (): fc.Arbitrary<BloodGroup> => {
  return fc.constantFrom<BloodGroup>(
    'A+',
    'A-',
    'B+',
    'B-',
    'AB+',
    'AB-',
    'O+',
    'O-'
  );
};

/**
 * Arbitrary for email addresses
 */
export const emailArbitrary = (): fc.Arbitrary<string> => {
  return fc
    .tuple(
      fc.stringOf(
        fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz0123456789'.split('')),
        {
          minLength: 3,
          maxLength: 20,
        }
      ),
      fc.constantFrom('gmail.com', 'yahoo.com', 'outlook.com', 'example.com')
    )
    .map(([local, domain]) => `${local}@${domain}`);
};

/**
 * Arbitrary for passwords (valid format)
 */
export const passwordArbitrary = (): fc.Arbitrary<string> => {
  return fc.stringOf(
    fc.constantFrom(
      ...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*'.split(
        ''
      )
    ),
    { minLength: 8, maxLength: 50 }
  );
};

/**
 * Arbitrary for names (first/last names)
 */
export const nameArbitrary = (): fc.Arbitrary<string> => {
  return fc.stringOf(
    fc.constantFrom(
      ...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ '.split('')
    ),
    {
      minLength: 2,
      maxLength: 30,
    }
  );
};

/**
 * Arbitrary for coordinates [longitude, latitude]
 * Constrained to reasonable geographic bounds
 */
export const coordinatesArbitrary = (): fc.Arbitrary<[number, number]> => {
  return fc.tuple(
    fc.double({ min: -180, max: 180, noNaN: true }), // longitude
    fc.double({ min: -90, max: 90, noNaN: true }) // latitude
  );
};

/**
 * Arbitrary for coordinates within a specific region
 */
export const coordinatesInRegionArbitrary = (
  centerLng: number,
  centerLat: number,
  radiusKm: number
): fc.Arbitrary<[number, number]> => {
  const radiusDeg = radiusKm / 111; // Approximate conversion
  return fc.tuple(
    fc.double({
      min: centerLng - radiusDeg,
      max: centerLng + radiusDeg,
      noNaN: true,
    }),
    fc.double({
      min: centerLat - radiusDeg,
      max: centerLat + radiusDeg,
      noNaN: true,
    })
  );
};

/**
 * Arbitrary for urgency levels
 */
export const urgencyLevelArbitrary = (): fc.Arbitrary<
  'low' | 'medium' | 'high' | 'emergency'
> => {
  return fc.constantFrom('low', 'medium', 'high', 'emergency');
};

/**
 * Arbitrary for user roles
 */
export const userRoleArbitrary = (): fc.Arbitrary<
  'donor' | 'seeker' | 'admin'
> => {
  return fc.constantFrom('donor', 'seeker', 'admin');
};

/**
 * Arbitrary for trust scores (0-100)
 */
export const trustScoreArbitrary = (): fc.Arbitrary<number> => {
  return fc.integer({ min: 0, max: 100 });
};

/**
 * Arbitrary for donation counts
 */
export const donationCountArbitrary = (): fc.Arbitrary<number> => {
  return fc.integer({ min: 0, max: 100 });
};

/**
 * Arbitrary for distances in kilometers
 */
export const distanceKmArbitrary = (
  maxDistance: number = 200
): fc.Arbitrary<number> => {
  return fc.double({
    min: 0,
    max: maxDistance,
    noNaN: true,
    noDefaultInfinity: true,
  });
};

/**
 * Arbitrary for dates within a range
 */
export const dateInRangeArbitrary = (
  startDate: Date,
  endDate: Date
): fc.Arbitrary<Date> => {
  return fc
    .integer({ min: startDate.getTime(), max: endDate.getTime() })
    .map(timestamp => new Date(timestamp));
};

/**
 * Arbitrary for past dates (for last donation date)
 */
export const pastDateArbitrary = (
  maxDaysAgo: number = 365
): fc.Arbitrary<Date> => {
  const now = Date.now();
  const maxAgo = maxDaysAgo * 24 * 60 * 60 * 1000;
  return fc
    .integer({ min: now - maxAgo, max: now })
    .map(timestamp => new Date(timestamp));
};

/**
 * Arbitrary for future dates (for expiration dates)
 */
export const futureDateArbitrary = (
  maxDaysAhead: number = 30
): fc.Arbitrary<Date> => {
  const now = Date.now();
  const maxAhead = maxDaysAhead * 24 * 60 * 60 * 1000;
  return fc
    .integer({ min: now, max: now + maxAhead })
    .map(timestamp => new Date(timestamp));
};

/**
 * Arbitrary for city names
 */
export const cityArbitrary = (): fc.Arbitrary<string> => {
  return fc.constantFrom(
    'New York',
    'Los Angeles',
    'Chicago',
    'Houston',
    'Phoenix',
    'Philadelphia',
    'San Antonio',
    'San Diego',
    'Dallas',
    'San Jose',
    'Austin',
    'Jacksonville',
    'Fort Worth',
    'Columbus',
    'Charlotte'
  );
};

/**
 * Arbitrary for phone numbers
 */
export const phoneNumberArbitrary = (): fc.Arbitrary<string> => {
  return fc
    .tuple(
      fc.integer({ min: 100, max: 999 }),
      fc.integer({ min: 100, max: 999 }),
      fc.integer({ min: 1000, max: 9999 })
    )
    .map(([area, prefix, line]) => `${area}-${prefix}-${line}`);
};

/**
 * Arbitrary for units of blood needed
 */
export const unitsNeededArbitrary = (): fc.Arbitrary<number> => {
  return fc.integer({ min: 1, max: 10 });
};

/**
 * Arbitrary for age
 */
export const ageArbitrary = (): fc.Arbitrary<number> => {
  return fc.integer({ min: 18, max: 65 }); // Typical blood donation age range
};

/**
 * Arbitrary for gender
 */
export const genderArbitrary = (): fc.Arbitrary<string> => {
  return fc.constantFrom('male', 'female', 'other');
};

/**
 * Arbitrary for medical conditions
 */
export const medicalConditionArbitrary = (): fc.Arbitrary<string> => {
  return fc.constantFrom(
    'Anemia',
    'Surgery',
    'Accident',
    'Cancer Treatment',
    'Pregnancy Complications',
    'Blood Disorder',
    'Trauma',
    'Organ Transplant'
  );
};

/**
 * Arbitrary for malicious input strings (for security testing)
 */
export const maliciousInputArbitrary = (): fc.Arbitrary<string> => {
  return fc.constantFrom(
    '<script>alert("XSS")</script>',
    "'; DROP TABLE users; --",
    '../../../etc/passwd',
    '${7*7}',
    '<img src=x onerror=alert(1)>',
    "' OR '1'='1",
    '{{7*7}}',
    '<iframe src="javascript:alert(1)">',
    '../../../../../../etc/passwd',
    'javascript:alert(1)'
  );
};

/**
 * Helper to run property tests with default configuration
 */
export const runPropertyTest = <T>(
  property: fc.IProperty<T>,
  config: Partial<typeof PBT_CONFIG> = {}
): void => {
  fc.assert(property, { ...PBT_CONFIG, ...config });
};
