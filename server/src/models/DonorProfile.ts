import mongoose, { Document, Schema } from 'mongoose';

export type BloodGroup =
  | 'A+'
  | 'A-'
  | 'B+'
  | 'B-'
  | 'AB+'
  | 'AB-'
  | 'O+'
  | 'O-';

export interface IMedicalClearance {
  isCleared: boolean;
  clearanceDate?: Date;
  expiryDate?: Date;
}

export interface IDonorPreferences {
  maxDistance: number; // km
  emergencyOnly: boolean;
  preferredTimes: string[];
}

export interface IResponseStats {
  averageResponseTime?: number; // minutes
  acceptanceRate?: number; // percentage
}

export interface IDonorProfile extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  bloodGroup: BloodGroup;
  lastDonationDate?: Date;
  isAvailable: boolean;
  donationCount: number;
  trustScore: number;
  medicalClearance: IMedicalClearance;
  preferences: IDonorPreferences;
  responseStats: IResponseStats;
  createdAt: Date;
  updatedAt: Date;

  // Methods
  isEligibleToDonate(): boolean;
  getDaysSinceLastDonation(): number;
  canDonateToBloodGroup(recipientBloodGroup: BloodGroup): boolean;
}

const MedicalClearanceSchema = new Schema<IMedicalClearance>(
  {
    isCleared: { type: Boolean, default: false },
    clearanceDate: { type: Date },
    expiryDate: { type: Date },
  },
  { _id: false }
);

const DonorPreferencesSchema = new Schema<IDonorPreferences>(
  {
    maxDistance: {
      type: Number,
      default: 25,
      min: 1,
      max: 100,
    },
    emergencyOnly: { type: Boolean, default: false },
    preferredTimes: [
      {
        type: String,
        enum: ['morning', 'afternoon', 'evening', 'night', 'anytime'],
      },
    ],
  },
  { _id: false }
);

const ResponseStatsSchema = new Schema<IResponseStats>(
  {
    averageResponseTime: {
      type: Number,
      min: 0,
    },
    acceptanceRate: {
      type: Number,
      min: 0,
      max: 100,
    },
  },
  { _id: false }
);

const DonorProfileSchema = new Schema<IDonorProfile>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    bloodGroup: {
      type: String,
      enum: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'],
      required: true,
      index: true,
    },
    lastDonationDate: {
      type: Date,
      index: true,
    },
    isAvailable: {
      type: Boolean,
      default: true,
      index: true,
    },
    donationCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    trustScore: {
      type: Number,
      default: 50,
      min: 0,
      max: 100,
      index: true,
    },
    medicalClearance: {
      type: MedicalClearanceSchema,
      default: () => ({ isCleared: false }),
    },
    preferences: {
      type: DonorPreferencesSchema,
      default: () => ({
        maxDistance: 25,
        emergencyOnly: false,
        preferredTimes: ['anytime'],
      }),
    },
    responseStats: {
      type: ResponseStatsSchema,
      default: () => ({}),
    },
  },
  {
    timestamps: true,
  }
);

// Compound indexes for performance optimization
DonorProfileSchema.index({ bloodGroup: 1, isAvailable: 1 });
DonorProfileSchema.index({ trustScore: -1 });
DonorProfileSchema.index({ lastDonationDate: -1 });
DonorProfileSchema.index({ userId: 1 }, { unique: true });

// Instance methods
DonorProfileSchema.methods.isEligibleToDonate = function (): boolean {
  if (!this.isAvailable || !this.medicalClearance.isCleared) {
    return false;
  }

  // Check if enough time has passed since last donation (56 days for whole blood)
  if (this.lastDonationDate) {
    const daysSinceLastDonation = this.getDaysSinceLastDonation();
    return daysSinceLastDonation >= 56;
  }

  return true;
};

DonorProfileSchema.methods.getDaysSinceLastDonation = function (): number {
  if (!this.lastDonationDate) {
    return Infinity;
  }

  const now = new Date();
  const diffTime = Math.abs(now.getTime() - this.lastDonationDate.getTime());
  return Math.floor(diffTime / (1000 * 60 * 60 * 24));
};

DonorProfileSchema.methods.canDonateToBloodGroup = function (
  recipientBloodGroup: BloodGroup
): boolean {
  const compatibilityMatrix: Record<BloodGroup, BloodGroup[]> = {
    'O-': ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'], // Universal donor
    'O+': ['O+', 'A+', 'B+', 'AB+'],
    'A-': ['A-', 'A+', 'AB-', 'AB+'],
    'A+': ['A+', 'AB+'],
    'B-': ['B-', 'B+', 'AB-', 'AB+'],
    'B+': ['B+', 'AB+'],
    'AB-': ['AB-', 'AB+'],
    'AB+': ['AB+'], // Universal recipient (can only donate to AB+)
  };

  const donorBloodGroup = this.bloodGroup as BloodGroup;
  return compatibilityMatrix[donorBloodGroup].includes(recipientBloodGroup);
};

export const DonorProfile = mongoose.model<IDonorProfile>(
  'DonorProfile',
  DonorProfileSchema
);
