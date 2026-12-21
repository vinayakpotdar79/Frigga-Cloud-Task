import { Project } from '../projects/project.model.js';
import { upsertRun } from '../runs/run.service.js';
import { ApiError } from '../../utils/ApiError.js';
import { assertObjectId } from '../../utils/objectId.js';
import { verifySignature } from './signature.js';
import { parseWorkflowRun } from './webhook.service.js';

// POST /api/webhooks/github/:projectId   (called by GitHub, not by the browser)
export async function receiveGithub(req, res) {
  assertObjectId(req.params.projectId, 'Project');
  const project = await Project.findById(req.params.projectId).select('+webhookSecret');
  if (!project) throw ApiError.notFound('Project not found');

  // 1. Authenticate: the signature must match the project's secret.
  if (!verifySignature(req.rawBody, req.get('X-Hub-Signature-256'), project.webhookSecret)) {
    throw ApiError.unauthorized('Invalid webhook signature');
  }

  // 2. Route by event type.
  const event = req.get('X-GitHub-Event');
  if (event === 'ping') return res.json({ message: 'pong' });
  if (event !== 'workflow_run') {
    return res.status(202).json({ message: `Event "${event}" ignored` });
  }

  // 3. Only finished runs are interesting.
  if (req.body.action !== 'completed') {
    return res.status(202).json({ message: `Action "${req.body.action}" ignored` });
  }

  // 4. The payload must come from the repository this project tracks.
  const repo = req.body.repository?.full_name;
  if (!repo || repo.toLowerCase() !== project.repoFullName.toLowerCase()) {
    throw ApiError.badRequest(`Payload repository "${repo}" does not match this project`);
  }

  const fields = parseWorkflowRun(req.body);
  const run = await upsertRun(project._id, fields);
  res.status(201).json({ message: 'Run stored', runId: run.runId, status: run.status });
}
