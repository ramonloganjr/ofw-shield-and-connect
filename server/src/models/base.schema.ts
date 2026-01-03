import { Schema, SchemaOptions } from 'mongoose';

export const baseSchemaOptions: SchemaOptions<any> = {
  timestamps: true,
  toJSON: {
    virtuals: true,
    transform: (_doc: any, ret: Record<string, unknown>) => {
      ret.id = String(ret._id);
      delete ret._id;
      delete ret.__v;
      return ret;
    },
  },
  toObject: {
    virtuals: true,
    transform: (_doc: any, ret: Record<string, unknown>) => {
      ret.id = String(ret._id);
      delete ret._id;
      delete ret.__v;
      return ret;
    },
  },
};

export const encryptedFieldSchema = new Schema(
  {
    encrypted: { type: String, required: true },
    iv: { type: String, required: true },
    salt: { type: String, required: true },
    tag: { type: String, required: true },
  },
  { _id: false }
);

export const geoLocationSchema = new Schema(
  {
    type: { type: String, enum: ['Point'], default: 'Point' },
    coordinates: { type: [Number], required: true }, // [longitude, latitude]
    accuracy: { type: Number },
    timestamp: { type: Date, default: Date.now },
  },
  { _id: false }
);

export default { baseSchemaOptions, encryptedFieldSchema, geoLocationSchema };
