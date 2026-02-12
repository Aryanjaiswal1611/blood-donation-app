import mongoose, { Document, Schema } from 'mongoose';
import { BloodGroup } from './DonorProfile';

export type UrgencyLevel = 'low' | 'medium' | 'high' | 'emergency';
export type RequestStatus = 'active' | 'fulfilled' | 'cancelled' | 'expired';
export type ContactStatus = 'contacted' | 'accepted' | 'rejected' | 'expired';

export interface IRequestLocation {
  hospital?: string;
  address: string;
  city: string;
  coordinates: [number, number]; // [longitude, latitude]
}

export interface IPatientInfo {
  age?: number;
  gender?: string;
  condition?: string;
}

export interface IMatchedDonor {
  donorId: mongoose.Types.ObjectId;
  contactedAt: Date;
  status: ContactStatus;
  chatRoomId?: mongoose.Types.ObjectId;
}

export interface IBloodRequest extends Document {
  _id: mongoose.Types.ObjectId;
  seekerId: mongoose.Types.ObjectId;
  bloodGroup: BloodGroup;
  urgencyLevel: UrgencyLevel;
  unitsNeeded: number;
  location: IRequestLocation;
  patientInfo: IPatientInfo;
  description: string;
  enhancedDescription?: string; // AI-enhanced version
  status: RequestStatus;
  expiresAt: Date;
  matchedDonors: IMatchedDonor[];
  createdAt: Date;
  updatedAt: Date;

  // Methods
  isExpired(): boolean;
  isActive(): boolean;
  addMatchedDonor(donorId: mongoose.Types.ObjectId): void;
  updateDonorStatus(
    donorId: mongoose.Types.ObjectId,
    status: ContactStatus
  ): void;
  getActiveMatches(): IMatchedDonor[];
}

const RequestLocationSchema = new Schema<IRequestLocation>(
  {
    hospital: { type: String, trim: true },
    address: { type: String, required: true, trim: true },
    city: { type: String, required: true, trim: true },
    coordinates: {
      type: [Number], // [longitude, latitude]
      required: true,
      validate: {
        validator: function (coordinates: number[]) {
          return (
            coordinates.length === 2 &&
            coordinates[0] >= -180 &&
            coordinates[0] <= 180 && // longitude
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

const PatientInfoSchema = new Schema<IPatientInfo>(
  {
    age: {
      type: Number,
      min: 0,
      max: 150,
    },
    gender: {
      type: String,
      enum: ['male', 'female', 'other', 'prefer-not-to-say'],
    },
    condition: {
      type: String,
      trim: true,
      maxlength: 500,
    },
  },
  { _id: false }
);

const MatchedDonorSchema = new Schema<IMatchedDonor>(
  {
    donorId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    contactedAt: {
      type: Date,
      default: Date.now,
    },
    status: {
      type: String,
      enum: ['contacted', 'accepted', 'rejected', 'expired'],
      default: 'contacted',
    },
    chatRoomId: {
      type: Schema.Types.ObjectId,
      ref: 'ChatRoom',
    },
  },
  { _id: false }
);

const BloodRequestSchema = new Schema<IBloodRequest>(
  {
    seekerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    bloodGroup: {
      type: String,
      enum: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'],
      required: true,
      index: true,
    },
    urgencyLevel: {
      type: String,
      enum: ['low', 'medium', 'high', 'emergency'],
      required: true,
      index: true,
    },
    unitsNeeded: {
      type: Number,
      required: true,
      min: 1,
      max: 10,
    },
    location: {
      type: RequestLocationSchema,
      required: true,
    },
    patientInfo: {
      type: PatientInfoSchema,
      default: () => ({}),
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },
    enhancedDescription: {
      type: String,
      trim: true,
      maxlength: 1500,
    },
    status: {
      type: String,
      enum: ['active', 'fulfilled', 'cancelled', 'expired'],
      default: 'active',
      index: true,
    },
    expiresAt: {
      type: Date,
      index: { expireAfterSeconds: 0 },
    },
    matchedDonors: [MatchedDonorSchema],
  },
  {
    timestamps: true,
  }
);

// Compound indexes for performance optimization
BloodRequestSchema.index({ bloodGroup: 1, status: 1, urgencyLevel: 1 });
BloodRequestSchema.index({ 'location.coordinates': '2dsphere' });
BloodRequestSchema.index({ seekerId: 1, createdAt: -1 });
BloodRequestSchema.index({ status: 1, expiresAt: 1 });
BloodRequestSchema.index({ urgencyLevel: 1, createdAt: -1 });

// Instance methods
BloodRequestSchema.methods.isExpired = function (): boolean {
  return new Date() > this.expiresAt;
};

BloodRequestSchema.methods.isActive = function (): boolean {
  return this.status === 'active' && !this.isExpired();
};

BloodRequestSchema.methods.addMatchedDonor = function (
  donorId: mongoose.Types.ObjectId
): void {
  const existingMatch = this.matchedDonors.find(
    (match: IMatchedDonor) => match.donorId.toString() === donorId.toString()
  );

  if (!existingMatch) {
    this.matchedDonors.push({
      donorId,
      contactedAt: new Date(),
      status: 'contacted',
    });
  }
};

BloodRequestSchema.methods.updateDonorStatus = function (
  donorId: mongoose.Types.ObjectId,
  status: ContactStatus
): void {
  const match = this.matchedDonors.find(
    (match: IMatchedDonor) => match.donorId.toString() === donorId.toString()
  );

  if (match) {
    match.status = status;
  }
};

BloodRequestSchema.methods.getActiveMatches = function (): IMatchedDonor[] {
  return this.matchedDonors.filter(
    (match: IMatchedDonor) =>
      match.status === 'contacted' || match.status === 'accepted'
  );
};

// Pre-save middleware to set expiration date
BloodRequestSchema.pre('save', function (next) {
  if (this.isNew && !this.expiresAt) {
    // Set expiration based on urgency level
    const hoursToExpire = {
      emergency: 24, // 1 day
      high: 72, // 3 days
      medium: 168, // 1 week
      low: 336, // 2 weeks
    };

    const hours = hoursToExpire[this.urgencyLevel];
    this.expiresAt = new Date(Date.now() + hours * 60 * 60 * 1000);
  }
  next();
});

export const BloodRequest = mongoose.model<IBloodRequest>(
  'BloodRequest',
  BloodRequestSchema
);
