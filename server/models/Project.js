import crypto from 'node:crypto';
import mongoose from 'mongoose';

const { Schema } = mongoose;

const collaboratorSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true },
    email: { type: String, required: true },
    role: { type: String, enum: ['admin', 'edit', 'view'], required: true },
  },
  { _id: false }
);

const commentSchema = new Schema(
  {
    filePath: { type: String, default: '', maxlength: 200 },
    line: { type: Number, default: null },
    text: { type: String, required: true, trim: true, maxlength: 1000 },
    authorId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    authorName: { type: String, required: true, maxlength: 80 },
    authorRole: { type: String, enum: ['owner', 'admin', 'edit', 'view'], required: true },
    status: {
      type: String,
      enum: ['open', 'approved', 'applied', 'declined'],
      default: 'open',
    },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const revisionSchema = new Schema(
  {
    path: { type: String, required: true, maxlength: 200 },
    previousContent: { type: String, default: '' },
    newContent: { type: String, default: '' },
    authorId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    authorName: { type: String, required: true, maxlength: 80 },
    authorRole: { type: String, enum: ['owner', 'admin', 'edit'], required: true },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const projectSchema = new Schema(
  {
    title: { type: String, default: 'Untitled', trim: true, maxlength: 100 },
    owner: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    shareId: { type: String, unique: true, default: () => crypto.randomUUID() },
    linkAccess: { type: String, enum: ['private', 'view', 'edit'], default: 'private' },
    collaborators: { type: [collaboratorSchema], default: [] },
    files: {
      type: [{ _id: false, path: String, content: String }],
      default: [],
    },
    comments: { type: [commentSchema], default: [] },
    revisions: { type: [revisionSchema], default: [] },
  },
  { timestamps: true }
);

export default mongoose.model('Project', projectSchema);
