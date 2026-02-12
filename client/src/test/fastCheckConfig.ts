/**
 * Fast-Check Configuration for Client-Side Property-Based Testing
 * 
 * Provides custom arbitraries and configuration for React component property-based tests
 */

import * as fc from 'fast-check';

/**
 * Default configuration for property-based tests
 */
export const PBT_CONFIG = {
  numRuns: 100, // Reduced for faster test execution
  verbose: false,
  seed: undefined,
  endOnFailure: false,
};

/**
 * Arbitrary for blood groups
 */
export const bloodGroupArbitrary = (): fc.Arbitrary<'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-'> => {
  return fc.constantFrom('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-');
};

/**
 * Arbitrary for urgency levels
 */
export const urgencyLevelArbitrary = (): fc.Arbitrary<'low' | 'medium' | 'high' | 'emergency'> => {
  return fc.constantFrom('low', 'medium', 'high', 'emergency');
};

/**
 * Arbitrary for user roles
 */
export const userRoleArbitrary = (): fc.Arbitrary<'donor' | 'seeker' | 'admin'> => {
  return fc.constantFrom('donor', 'seeker', 'admin');
};

/**
 * Arbitrary for theme modes
 */
export const themeModeArbitrary = (): fc.Arbitrary<'light' | 'dark'> => {
  return fc.constantFrom('light', 'dark');
};

/**
 * Arbitrary for boolean values (for toggles, checkboxes)
 */
export const booleanArbitrary = (): fc.Arbitrary<boolean> => {
  return fc.boolean();
};

/**
 * Arbitrary for loading states
 */
export const loadingStateArbitrary = (): fc.Arbitrary<'idle' | 'loading' | 'success' | 'error'> => {
  return fc.constantFrom('idle', 'loading', 'success', 'error');
};

/**
 * Arbitrary for notification types
 */
export const notificationTypeArbitrary = (): fc.Arbitrary<
  'blood_request' | 'message' | 'donation_reminder' | 'system'
> => {
  return fc.constantFrom('blood_request', 'message', 'donation_reminder', 'system');
};

/**
 * Arbitrary for toast types
 */
export const toastTypeArbitrary = (): fc.Arbitrary<'success' | 'error' | 'warning' | 'info'> => {
  return fc.constantFrom('success', 'error', 'warning', 'info');
};

/**
 * Arbitrary for language codes
 */
export const languageCodeArbitrary = (): fc.Arbitrary<'en' | 'es' | 'fr' | 'de'> => {
  return fc.constantFrom('en', 'es', 'fr', 'de');
};

/**
 * Arbitrary for accessibility font sizes
 */
export const fontSizeArbitrary = (): fc.Arbitrary<'small' | 'medium' | 'large' | 'extra-large'> => {
  return fc.constantFrom('small', 'medium', 'large', 'extra-large');
};

/**
 * Arbitrary for screen sizes
 */
export const screenSizeArbitrary = (): fc.Arbitrary<'mobile' | 'tablet' | 'desktop'> => {
  return fc.constantFrom('mobile', 'tablet', 'desktop');
};

/**
 * Arbitrary for viewport widths
 */
export const viewportWidthArbitrary = (): fc.Arbitrary<number> => {
  return fc.integer({ min: 320, max: 1920 });
};

/**
 * Arbitrary for viewport heights
 */
export const viewportHeightArbitrary = (): fc.Arbitrary<number> => {
  return fc.integer({ min: 568, max: 1080 });
};

/**
 * Arbitrary for trust scores (0-100)
 */
export const trustScoreArbitrary = (): fc.Arbitrary<number> => {
  return fc.integer({ min: 0, max: 100 });
};

/**
 * Arbitrary for distances in kilometers
 */
export const distanceKmArbitrary = (maxDistance: number = 200): fc.Arbitrary<number> => {
  return fc.double({ min: 0, max: maxDistance, noNaN: true, noDefaultInfinity: true });
};

/**
 * Arbitrary for email addresses
 */
export const emailArbitrary = (): fc.Arbitrary<string> => {
  return fc
    .tuple(
      fc.stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz0123456789'.split('')), {
        minLength: 3,
        maxLength: 20,
      }),
      fc.constantFrom('gmail.com', 'yahoo.com', 'outlook.com', 'example.com')
    )
    .map(([local, domain]) => `${local}@${domain}`);
};

/**
 * Arbitrary for names
 */
export const nameArbitrary = (): fc.Arbitrary<string> => {
  return fc.stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ '.split('')), {
    minLength: 2,
    maxLength: 30,
  });
};

/**
 * Arbitrary for short text (descriptions, messages)
 */
export const shortTextArbitrary = (): fc.Arbitrary<string> => {
  return fc.string({ minLength: 10, maxLength: 200 });
};

/**
 * Arbitrary for long text (detailed descriptions)
 */
export const longTextArbitrary = (): fc.Arbitrary<string> => {
  return fc.string({ minLength: 50, maxLength: 1000 });
};

/**
 * Arbitrary for phone numbers
 */
export const phoneNumberArbitrary = (): fc.Arbitrary<string> => {
  return fc
    .tuple(fc.integer({ min: 100, max: 999 }), fc.integer({ min: 100, max: 999 }), fc.integer({ min: 1000, max: 9999 }))
    .map(([area, prefix, line]) => `${area}-${prefix}-${line}`);
};

/**
 * Arbitrary for ages
 */
export const ageArbitrary = (): fc.Arbitrary<number> => {
  return fc.integer({ min: 18, max: 65 });
};

/**
 * Arbitrary for units of blood
 */
export const unitsNeededArbitrary = (): fc.Arbitrary<number> => {
  return fc.integer({ min: 1, max: 10 });
};

/**
 * Arbitrary for dates in the past
 */
export const pastDateArbitrary = (maxDaysAgo: number = 365): fc.Arbitrary<Date> => {
  const now = Date.now();
  const maxAgo = maxDaysAgo * 24 * 60 * 60 * 1000;
  return fc.integer({ min: now - maxAgo, max: now }).map(timestamp => new Date(timestamp));
};

/**
 * Arbitrary for dates in the future
 */
export const futureDateArbitrary = (maxDaysAhead: number = 30): fc.Arbitrary<Date> => {
  const now = Date.now();
  const maxAhead = maxDaysAhead * 24 * 60 * 60 * 1000;
  return fc.integer({ min: now, max: now + maxAhead }).map(timestamp => new Date(timestamp));
};

/**
 * Arbitrary for CSS colors (hex format)
 */
export const colorArbitrary = (): fc.Arbitrary<string> => {
  return fc
    .tuple(fc.hexaString({ minLength: 6, maxLength: 6 }))
    .map(([hex]) => `#${hex}`);
};

/**
 * Arbitrary for opacity values (0-1)
 */
export const opacityArbitrary = (): fc.Arbitrary<number> => {
  return fc.double({ min: 0, max: 1, noNaN: true });
};

/**
 * Arbitrary for animation durations (ms)
 */
export const animationDurationArbitrary = (): fc.Arbitrary<number> => {
  return fc.integer({ min: 100, max: 1000 });
};

/**
 * Arbitrary for z-index values
 */
export const zIndexArbitrary = (): fc.Arbitrary<number> => {
  return fc.integer({ min: 0, max: 9999 });
};

/**
 * Arbitrary for percentage values (0-100)
 */
export const percentageArbitrary = (): fc.Arbitrary<number> => {
  return fc.integer({ min: 0, max: 100 });
};

/**
 * Arbitrary for coordinates [longitude, latitude]
 */
export const coordinatesArbitrary = (): fc.Arbitrary<[number, number]> => {
  return fc.tuple(
    fc.double({ min: -180, max: 180, noNaN: true }),
    fc.double({ min: -90, max: 90, noNaN: true })
  );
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
    'San Jose'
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
