import mongoose, { Document, Schema } from 'mongoose';

export interface ISeekerPreferences {
  maxDistance: number; // km
  emergencyNotifications: boolean;
  preferredContactMethod: 'email' | 'sms' | 'both';
}

export interface IRequestStats {
  totalRequests: number;
  fulfilledRequests: number;
  averageResponseTime?: number; // minutes to get first donor response
  successRate?: number; // percentage of fulfilled requests
}

export interface ISeekerProfile extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  trustScore: number;
  preferences: ISeekerPreferences;
  requestStats: IRequestStats;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;

  // Methods
  getSuccessRate(): number;
  updateRequestStats(fulfilled: boolean, responseTime?: number): void;
}

const SeekerPreferencesSchema = new Schema<ISeekerPreferences>(
  {
    maxDistance: {
      type: Number,
      default: 50,
      min: 1,
      max: 200,
    },
    emergencyNotifications: { type: Boolean, default: true },
    preferredContactMethod: {
      type: String,
      enum: ['email', 'sms', 'both'],
      default: 'both',
    },
  },
  { _id: false }
);

const RequestStatsSchema = new Schema<IRequestStats>(
  {
    totalRequests: {
      type: Number,
      default: 0,
      min: 0,
    },
    fulfilledRequests: {
      type: Number,
      default: 0,
      min: 0,
    },
    averageResponseTime: {
      type: Number,
      min: 0,
    },
    successRate: {
      type: Number,
      min: 0,
      max: 100,
    },
  },
  { _id: false }
);

const SeekerProfileSchema = new Schema<ISeekerProfile>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    trustScore: {
      type: Number,
      default: 50,
      min: 0,
      max: 100,
    },
    preferences: {
      type: SeekerPreferencesSchema,
      default: () => ({
        maxDistance: 50,
        emergencyNotifications: true,
        preferredContactMethod: 'both',
      }),
    },
    requestStats: {
      type: RequestStatsSchema,
      default: () => ({
        totalRequests: 0,
        fulfilledRequests: 0,
      }),
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

// Indexes for performance optimization
SeekerProfileSchema.index({ userId: 1 }, { unique: true });
SeekerProfileSchema.index({ trustScore: -1 });
SeekerProfileSchema.index({ isActive: 1 });
SeekerProfileSchema.index({ 'requestStats.totalRequests': -1 });

// Instance methods
SeekerProfileSchema.methods.getSuccessRate = function (): number {
  if (this.requestStats.totalRequests === 0) {
    return 0;
  }
  return Math.round(
    (this.requestStats.fulfilledRequests / this.requestStats.totalRequests) *
      100
  );
};

SeekerProfileSchema.methods.updateRequestStats = function (
  fulfilled: boolean,
  responseTime?: number
): void {
  this.requestStats.totalRequests += 1;

  if (fulfilled) {
    this.requestStats.fulfilledRequests += 1;
  }

  // Update average response time if provided
  if (responseTime !== undefined) {
    const currentAvg = this.requestStats.averageResponseTime || 0;
    this.requestStats.averageResponseTime =
      currentAvg === 0 ? responseTime : (currentAvg + responseTime) / 2;
  }

  // Update success rate
  this.requestStats.successRate = this.getSuccessRate();

  // Update trust score based on request behavior
  if (fulfilled) {
    this.trustScore = Math.min(100, this.trustScore + 3);
  } else if (this.requestStats.totalRequests > 1) {
    // Only decrease trust score if they have multiple requests
    this.trustScore = Math.max(0, this.trustScore - 1);
  }
};

export const SeekerProfile = mongoose.model<ISeekerProfile>(
  'SeekerProfile',
  SeekerProfileSchema
);
