import mongoose, { Document, Schema } from 'mongoose';

export interface ISecurityAuditLog extends Document {
  _id: mongoose.Types.ObjectId;
  userId?: mongoose.Types.ObjectId;
  eventType:
    | 'login_attempt'
    | 'login_success'
    | 'login_failure'
    | 'logout'
    | 'password_change'
    | 'token_refresh'
    | 'suspicious_activity'
    | 'rate_limit_exceeded'
    | 'unauthorized_access'
    | 'data_access'
    | 'data_modification'
    | 'security_violation'
    | 'account_lockout';
  severity: 'low' | 'medium' | 'high' | 'critical';
  ipAddress: string;
  userAgent?: string;
  endpoint?: string;
  method?: string;
  statusCode?: number;
  message: string;
  metadata?: any;
  timestamp: Date;
  flagged: boolean;
  resolved: boolean;
  resolvedBy?: mongoose.Types.ObjectId;
  resolvedAt?: Date;
}

const SecurityAuditLogSchema = new Schema<ISecurityAuditLog>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      index: true,
    },
    eventType: {
      type: String,
      required: true,
      index: true,
      enum: [
        'login_attempt',
        'login_success',
        'login_failure',
        'logout',
        'password_change',
        'token_refresh',
        'suspicious_activity',
        'rate_limit_exceeded',
        'unauthorized_access',
        'data_access',
        'data_modification',
        'security_violation',
        'account_lockout',
      ],
    },
    severity: {
      type: String,
      required: true,
      index: true,
      enum: ['low', 'medium', 'high', 'critical'],
      default: 'low',
    },
    ipAddress: {
      type: String,
      required: true,
      index: true,
    },
    userAgent: {
      type: String,
    },
    endpoint: {
      type: String,
      index: true,
    },
    method: {
      type: String,
      enum: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    },
    statusCode: {
      type: Number,
    },
    message: {
      type: String,
      required: true,
    },
    metadata: {
      type: Schema.Types.Mixed,
      default: {},
    },
    timestamp: {
      type: Date,
      default: Date.now,
      index: true,
    },
    flagged: {
      type: Boolean,
      default: false,
      index: true,
    },
    resolved: {
      type: Boolean,
      default: false,
      index: true,
    },
    resolvedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    resolvedAt: {
      type: Date,
    },
  },
  {
    timestamps: false,
    toJSON: {
      transform: function (_doc: any, ret: any) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

// Compound indexes for performance
SecurityAuditLogSchema.index({ userId: 1, timestamp: -1 });
SecurityAuditLogSchema.index({ eventType: 1, timestamp: -1 });
SecurityAuditLogSchema.index({ severity: 1, flagged: 1, timestamp: -1 });
SecurityAuditLogSchema.index({ ipAddress: 1, timestamp: -1 });
SecurityAuditLogSchema.index({ flagged: 1, resolved: 1 });

// TTL index to automatically delete old logs after 1 year
SecurityAuditLogSchema.index(
  { timestamp: 1 },
  { expireAfterSeconds: 31536000 }
);

export const SecurityAuditLog = mongoose.model<ISecurityAuditLog>(
  'SecurityAuditLog',
  SecurityAuditLogSchema
);
