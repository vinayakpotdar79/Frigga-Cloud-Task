import mongoose from 'mongoose';

// One finished GitHub Actions workflow run (one attempt).
const runSchema = new mongoose.Schema(
  {
    project: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true },
    runId: { type: Number, required: true }, // GitHub's run id
    runAttempt: { type: Number, required: true, default: 1 }, // re-runs share runId, bump attempt
    workflowName: { type: String, required: true, trim: true },
    branch: { type: String, default: '' },
    commitSha: { type: String, required: true },
    event: { type: String, default: '' }, // push, pull_request, ...
    actor: { type: String, default: '' },
    conclusion: { type: String, default: '' }, // raw GitHub value
    // Normalised outcome used by all statistics
    status: { type: String, required: true, enum: ['success', 'failure', 'cancelled', 'other'] },
    startedAt: { type: Date, required: true },
    completedAt: { type: Date, required: true },
    durationSec: { type: Number, required: true, min: 0 },
    htmlUrl: { type: String, default: '' },
  },
  { timestamps: true }
);

// Idempotency: GitHub may deliver the same webhook twice. This makes the upsert safe.
runSchema.index({ project: 1, runId: 1, runAttempt: 1 }, { unique: true });
// Every dashboard query filters by project and a time window.
runSchema.index({ project: 1, startedAt: -1 });

export const Run = mongoose.model('Run', runSchema);
