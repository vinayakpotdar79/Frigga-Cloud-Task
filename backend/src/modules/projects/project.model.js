import mongoose from 'mongoose';

// A "project" is one GitHub repository whose workflow runs we track.
const projectSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    // "owner/repo", shown in the UI and compared with webhook payloads
    repoFullName: { type: String, required: true, trim: true, maxlength: 140 },
    // Shared secret used to verify GitHub's HMAC signature. Hidden by default.
    webhookSecret: { type: String, required: true, select: false },
  },
  { timestamps: true }
);

projectSchema.index({ owner: 1, repoFullName: 1 }, { unique: true });

export const Project = mongoose.model('Project', projectSchema);
