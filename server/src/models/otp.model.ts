import mongoose, { Schema, Document } from 'mongoose';

export interface IOTP extends Document {
  phone: string;
  code: string;
  purpose: 'registration' | 'login' | 'pin_reset';
  attempts: number;
  verified: boolean;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const otpSchema = new Schema(
  {
    phone: { type: String, required: true, index: true },
    code: { type: String, required: true },
    purpose: { 
      type: String, 
      required: true, 
      enum: ['registration', 'login', 'pin_reset'] 
    },
    attempts: { type: Number, default: 0 },
    verified: { type: Boolean, default: false },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true }
);

// Compound index for efficient lookups
otpSchema.index({ phone: 1, purpose: 1, verified: 1 });

// TTL index to auto-delete expired OTPs after 1 hour
otpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 3600 });

export const OTP = mongoose.model<IOTP>('OTP', otpSchema);
export default OTP;
