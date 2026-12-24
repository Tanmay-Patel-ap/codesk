import crypto from 'node:crypto';
import mongoose from 'mongoose';

const { Schema } = mongoose;

const projectSchema = new Schema(
  {
    title: { type: String, default: 'Untitled', trim: true, maxlength: 100 },
    owner: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    shareId: { type: String, unique: true, default: () => crypto.randomUUID() },
    linkAccess: { type: String, enum: ['private', 'view', 'edit'], default: 'private' },
    files: {
      type: [{ _id: false, path: String, content: String }],
      default: [],
    },
  },
  { timestamps: true }
);

export default mongoose.model('Project', projectSchema);
