import { Run } from './run.model.js';

// Insert a run, or update it if we already have this (project, runId, attempt).
export function upsertRun(projectId, fields) {
  return Run.findOneAndUpdate(
    { project: projectId, runId: fields.runId, runAttempt: fields.runAttempt },
    { $set: { ...fields, project: projectId } },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true, runValidators: true }
  );
}

export async function listRuns(projectId, { page, limit, status, branch, workflow }) {
  const filter = { project: projectId };
  if (status) filter.status = status;
  if (branch) filter.branch = branch;
  if (workflow) filter.workflowName = workflow;

  const [runs, total] = await Promise.all([
    Run.find(filter)
      .sort({ startedAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Run.countDocuments(filter),
  ]);

  return { runs, page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) };
}
