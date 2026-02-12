/**
 * Location Privacy Service for Blood Donation Platform
 * Handles location privacy settings, visibility controls, and data encryption
 */

import mongoose from 'mongoose';
import crypto from 'crypto';
import { User } from '../models/User';
import { DonorProfile } from '../models/DonorProfile';
import { SeekerProfile } from '../models/SeekerProfile';
import {
  Coordinates,
  LocationPrivacySettings,
  generateCityApproximateCoordinates,
  getCityCenterCoordinates,
} from '../utils/locationUtils';

export interface UserLocationPrivacy {
  userId: mongoose.Types.ObjectId;
  visibilityRadius: number; // km
  showExactLocation: boolean;
  allowCityBasedMatching: boolean;
  encryptedCoordinates?: string;
  lastLocationUpdate: Date;
}

export interface LocationVisibilitySettings {
  showToAll: boolean;
  showToMatchedOnly: boolean;
  showApproximateOnly: boolean;
  visibilityRadius: number;
}

export class LocationPrivacyService {
  private readonly ENCRYPTION_KEY = this.getEncryptionKey();
  private readonly DEFAULT_VISIBILITY_RADIUS = 25; // km
  private readonly MAX_VISIBILITY_RADIUS = 100; // km

  /**
   * Get or generate encryption key for location data
   */
  private getEncryptionKey(): Buffer {
    const key = process.env.LOCATION_ENCRYPTION_KEY;
    if (!key) {
      throw new Error(
        'LOCATION_ENCRYPTION_KEY environment variable is required'
      );
    }
    return crypto.scryptSync(key, 'salt', 32);
  }

  /**
   * Encrypt location coordinates
   */
  encryptCoordinates(coordinates: Coordinates): string {
    try {
      const cipher = crypto.createCipher('aes-256-cbc', this.ENCRYPTION_KEY);

      const data = JSON.stringify(coordinates);
      let encrypted = cipher.update(data, 'utf8', 'hex');
      encrypted += cipher.final('hex');

      return encrypted;
    } catch (error) {
      console.error('Error encrypting coordinates:', error);
      throw new Error('Failed to encrypt coordinates');
    }
  }

  /**
   * Decrypt location coordinates
   */
  decryptCoordinates(encryptedData: string): Coordinates {
    try {
      const decipher = crypto.createDecipher(
        'aes-256-cbc',
        this.ENCRYPTION_KEY
      );

      let decrypted = decipher.update(encryptedData, 'hex', 'utf8');
      decrypted += decipher.final('utf8');

      return JSON.parse(decrypted);
    } catch (error) {
      console.error('Error decrypting coordinates:', error);
      throw new Error('Failed to decrypt coordinates');
    }
  }

  /**
   * Set location privacy settings for a user
   */
  async setLocationPrivacySettings(
    userId: mongoose.Types.ObjectId,
    settings: LocationPrivacySettings
  ): Promise<void> {
    try {
      // Validate settings
      if (
        settings.visibilityRadius < 1 ||
        settings.visibilityRadius > this.MAX_VISIBILITY_RADIUS
      ) {
        throw new Error(
          `Visibility radius must be between 1 and ${this.MAX_VISIBILITY_RADIUS} km`
        );
      }

      // Update donor profile if user is a donor
      const donorProfile = await DonorProfile.findOne({ userId });
      if (donorProfile) {
        await DonorProfile.findByIdAndUpdate(donorProfile._id, {
          $set: {
            'preferences.maxDistance': settings.visibilityRadius,
            updatedAt: new Date(),
          },
        });
      }

      // Update seeker profile if user is a seeker
      const seekerProfile = await SeekerProfile.findOne({ userId });
      if (seekerProfile) {
        await SeekerProfile.findByIdAndUpdate(seekerProfile._id, {
          $set: {
            'preferences.maxDistance': settings.visibilityRadius,
            updatedAt: new Date(),
          },
        });
      }

      // Store privacy settings in user document (using a custom field)
      await User.findByIdAndUpdate(userId, {
        $set: {
          'locationPrivacy.visibilityRadius': settings.visibilityRadius,
          'locationPrivacy.showExactLocation': settings.showExactLocation,
          'locationPrivacy.allowCityBasedMatching':
            settings.allowCityBasedMatching,
          'locationPrivacy.lastUpdate': new Date(),
          updatedAt: new Date(),
        },
      });
    } catch (error) {
      console.error('Error setting location privacy settings:', error);
      throw new Error('Failed to update location privacy settings');
    }
  }

  /**
   * Get location privacy settings for a user
   */
  async getLocationPrivacySettings(
    userId: mongoose.Types.ObjectId
  ): Promise<LocationPrivacySettings> {
    try {
      const user = await User.findById(userId);
      if (!user) {
        throw new Error('User not found');
      }

      // Return default settings if none are set
      const locationPrivacy = (user as any).locationPrivacy;
      return {
        visibilityRadius:
          locationPrivacy?.visibilityRadius || this.DEFAULT_VISIBILITY_RADIUS,
        showExactLocation: locationPrivacy?.showExactLocation !== false, // Default to true
        allowCityBasedMatching:
          locationPrivacy?.allowCityBasedMatching !== false, // Default to true
      };
    } catch (error) {
      console.error('Error getting location privacy settings:', error);
      throw new Error('Failed to get location privacy settings');
    }
  }

  /**
   * Get user location with privacy controls applied
   */
  async getUserLocationWithPrivacy(userId: mongoose.Types.ObjectId): Promise<{
    coordinates: Coordinates;
    city: string;
    state: string;
    country: string;
    isApproximate: boolean;
  }> {
    try {
      const user = await User.findById(userId);
      if (!user) {
        throw new Error('User not found');
      }

      const privacySettings = await this.getLocationPrivacySettings(userId);

      const coordinates: Coordinates = {
        longitude: user.location.coordinates[0],
        latitude: user.location.coordinates[1],
      };

      let resultCoordinates = coordinates;
      let isApproximate = false;

      // Apply privacy controls
      if (!privacySettings.showExactLocation) {
        // Use city-based approximate coordinates
        const cityCenter = getCityCenterCoordinates(
          user.location.city,
          user.location.state
        );
        if (cityCenter) {
          resultCoordinates = generateCityApproximateCoordinates(cityCenter, 5);
          isApproximate = true;
        }
      }

      return {
        coordinates: resultCoordinates,
        city: user.location.city,
        state: user.location.state,
        country: user.location.country,
        isApproximate,
      };
    } catch (error) {
      console.error('Error getting user location with privacy:', error);
      throw new Error('Failed to get user location');
    }
  }
}
