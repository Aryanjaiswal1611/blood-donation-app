import mongoose, { Document, Schema } from 'mongoose';
import bcrypt from 'bcrypt';
import { config } from '../config/environment';

export interface ILocation {
  city: string;
  state: string;
  country: string;
  coordinates: [number, number]; // [longitude, latitude]
}

export interface IDeviceToken {
  token: string;
  platform: 'ios' | 'android' | 'web';
  deviceId: string;
  lastUsed: Date;
}

export interface INotificationPreferences {
  pushNotifications: boolean;
  emailNotifications: boolean;
  smsNotifications: boolean;
  emergencyAlerts: boolean;
  donorResponseAlerts: boolean;
  requestUpdates: boolean;
  cooldownReminders: boolean;
  dailySummary: boolean;
}

export interface ISecurityInfo {
  flagged: boolean;
  flaggedAt?: Date;
  flagReason?: string;
  lastPasswordChange?: Date;
  failedLoginAttempts: number;
  lastFailedLogin?: Date;
  accountLockedUntil?: Date;
}

export interface IUser extends Document {
  _id: mongoose.Types.ObjectId;
  email: string;
  passwordHash: string;
  firstName: string;
  lastName: string;
  role: 'donor' | 'seeker' | 'admin';
  isVerified: boolean;
  isActive: boolean;
  location: ILocation;
  googleId?: string; // Google OAuth ID
  deviceTokens: IDeviceToken[];
  notificationPreferences: INotificationPreferences;
  security: ISecurityInfo;
  createdAt: Date;
  updatedAt: Date;

  // Methods
  comparePassword(candidatePassword: string): Promise<boolean>;
  getFullName(): string;
}

export interface IUserModel extends mongoose.Model<IUser> {
  hashPassword(password: string): Promise<string>;
}

const LocationSchema = new Schema<ILocation>(
  {
    city: { type: String, required: true },
    state: { type: String, required: true },
    country: { type: String, required: true },
    coordinates: {
      type: [Number], // [longitude, latitude]
      required: true,
      validate: {
        validator: function (coordinates: number[]) {
          return (
            coordinates &&
            coordinates.length === 2 &&
            typeof coordinates[0] === 'number' &&
            coordinates[0] >= -180 &&
            coordinates[0] <= 180 && // longitude
            typeof coordinates[1] === 'number' &&
            coordinates[1] >= -90 &&
            coordinates[1] <= 90
          ); // latitude
        },
        message: 'Coordinates must be [longitude, latitude] with valid ranges',
      },
    },
  },
  { _id: false }
);

const DeviceTokenSchema = new Schema<IDeviceToken>(
  {
    token: { type: String, required: true },
    platform: {
      type: String,
      enum: ['ios', 'android', 'web'],
      required: true,
    },
    deviceId: { type: String, required: true },
    lastUsed: { type: Date, default: Date.now },
  },
  { _id: false }
);

const NotificationPreferencesSchema = new Schema<INotificationPreferences>(
  {
    pushNotifications: { type: Boolean, default: true },
    emailNotifications: { type: Boolean, default: true },
    smsNotifications: { type: Boolean, default: false },
    emergencyAlerts: { type: Boolean, default: true },
    donorResponseAlerts: { type: Boolean, default: true },
    requestUpdates: { type: Boolean, default: true },
    cooldownReminders: { type: Boolean, default: true },
    dailySummary: { type: Boolean, default: false },
  },
  { _id: false }
);

const SecurityInfoSchema = new Schema<ISecurityInfo>(
  {
    flagged: { type: Boolean, default: false, index: true },
    flaggedAt: { type: Date },
    flagReason: { type: String },
    lastPasswordChange: { type: Date },
    failedLoginAttempts: { type: Number, default: 0 },
    lastFailedLogin: { type: Date },
    accountLockedUntil: { type: Date },
  },
  { _id: false }
);

const UserSchema = new Schema<IUser>(
  {
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      validate: {
        validator: function (email: string) {
          return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
        },
        message: 'Please provide a valid email address',
      },
    },
    passwordHash: {
      type: String,
      required: function (this: IUser) {
        // Password is required only if Google ID is not present
        return !this.googleId;
      },
      minlength: [14, 'Password hash must be at least 14 characters'], // Allow test hashes
    },
    firstName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 50,
    },
    lastName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 50,
    },
    role: {
      type: String,
      enum: ['donor', 'seeker', 'admin'],
      required: true,
      index: true,
    },
    isVerified: {
      type: Boolean,
      default: false,
      index: true,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    location: {
      type: LocationSchema,
      required: true,
    },
    googleId: {
      type: String,
    },
    deviceTokens: {
      type: [DeviceTokenSchema],
      default: [],
    },
    notificationPreferences: {
      type: NotificationPreferencesSchema,
      default: () => ({
        pushNotifications: true,
        emailNotifications: true,
        smsNotifications: false,
        emergencyAlerts: true,
        donorResponseAlerts: true,
        requestUpdates: true,
        cooldownReminders: true,
        dailySummary: false,
      }),
    },
    security: {
      type: SecurityInfoSchema,
      default: () => ({
        flagged: false,
        failedLoginAttempts: 0,
      }),
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: function (_doc: any, ret: any) {
        delete ret.passwordHash;
        delete ret.googleId; // Don't expose Google ID in API responses
        delete ret.__v;
        return ret;
      },
    },
  }
);

// Indexes for performance optimization
UserSchema.index({ email: 1 }, { unique: true });
UserSchema.index({ googleId: 1 }, { unique: true, sparse: true });
UserSchema.index({ 'location.coordinates': '2dsphere' });
UserSchema.index({ role: 1, isActive: 1 });
UserSchema.index({ createdAt: -1 });

// Instance methods
UserSchema.methods.comparePassword = async function (
  this: IUser,
  candidatePassword: string
): Promise<boolean> {
  // OAuth users don't have passwords
  if (this.googleId && this.passwordHash === 'oauth_user_no_password') {
    return false;
  }
  return bcrypt.compare(candidatePassword, this.passwordHash);
};

UserSchema.methods.getFullName = function (this: IUser): string {
  return `${this.firstName} ${this.lastName}`;
};

// Static methods
UserSchema.statics.hashPassword = async function (
  password: string
): Promise<string> {
  return bcrypt.hash(password, config.BCRYPT_ROUNDS);
};

// Pre-save middleware for password hashing
UserSchema.pre('save', async function (this: IUser, next) {
  // Skip password hashing if user has Google OAuth
  if (this.googleId && !this.passwordHash) {
    // Set a placeholder password hash for OAuth users
    this.passwordHash = 'oauth_user_no_password';
    return next();
  }

  if (!this.isModified('passwordHash')) {
    return next();
  }

  try {
    // Only hash if it's not already hashed (for direct password updates)
    if (
      !this.passwordHash.startsWith('$2b$') &&
      this.passwordHash !== 'oauth_user_no_password'
    ) {
      this.passwordHash = await bcrypt.hash(
        this.passwordHash,
        config.BCRYPT_ROUNDS
      );
    }
    next();
  } catch (error) {
    next(error as Error);
  }
});

export const User = mongoose.model<IUser, IUserModel>('User', UserSchema);
