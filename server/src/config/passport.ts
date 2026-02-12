import passport from 'passport';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import { config } from './environment';
import { User } from '../models/User';
import { AppError } from '../utils/AppError';

/**
 * Configure Google OAuth strategy
 */
export const configurePassport = (): void => {
  // Google OAuth Strategy
  if (config.GOOGLE_CLIENT_ID && config.GOOGLE_CLIENT_SECRET) {
    passport.use(
      new GoogleStrategy(
        {
          clientID: config.GOOGLE_CLIENT_ID,
          clientSecret: config.GOOGLE_CLIENT_SECRET,
          callbackURL: '/api/auth/google/callback',
          scope: ['profile', 'email'],
        },
        async (_accessToken, _refreshToken, profile, done) => {
          try {
            // Extract user information from Google profile
            const email = profile.emails?.[0]?.value;
            const firstName = profile.name?.givenName;
            const lastName = profile.name?.familyName;
            const googleId = profile.id;

            if (!email || !firstName || !lastName) {
              return done(
                new AppError('Incomplete profile information from Google', 400)
              );
            }

            // Check if user already exists with this email
            let user = await User.findOne({ email: email.toLowerCase() });

            if (user) {
              // User exists - link Google account if not already linked
              if (!user.googleId) {
                user.googleId = googleId;
                user.isVerified = true; // Google accounts are considered verified
                await user.save();
              }
              return done(null, user);
            }

            // Create new user with Google OAuth
            // For new Google OAuth users, we need to set a default location
            // This will be updated by the user during profile completion
            const defaultLocation = {
              city: 'Unknown',
              state: 'Unknown',
              country: 'Unknown',
              coordinates: [0, 0] as [number, number], // Default coordinates
            };

            user = new User({
              email: email.toLowerCase(),
              firstName,
              lastName,
              googleId,
              isVerified: true, // Google accounts are considered verified
              role: 'seeker', // Default role, can be changed later
              location: defaultLocation,
              // No password hash needed for OAuth users
              passwordHash: '', // Will be handled by pre-save middleware
            });

            await user.save();
            return done(null, user);
          } catch (error) {
            return done(error);
          }
        }
      )
    );
  }

  // Serialize user for session (not used in JWT setup, but required by Passport)
  passport.serializeUser((user: any, done) => {
    done(null, user._id);
  });

  // Deserialize user from session (not used in JWT setup, but required by Passport)
  passport.deserializeUser(async (id: string, done) => {
    try {
      const user = await User.findById(id);
      done(null, user);
    } catch (error) {
      done(error);
    }
  });
};
