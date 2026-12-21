import * as projectService from './project.service.js';
import { env } from '../../config/env.js';
import { ApiError } from '../../utils/ApiError.js';

export async function create(req, res) {
  const project = await projectService.createProject(req.user._id, req.valid.body);
  res.status(201).json({ project });
}

export async function list(req, res) {
  const projects = await projectService.listProjects(req.user._id);
  res.json({ projects });
}

// Owner can read the webhook secret again, because they must paste it into GitHub.
// Except the shared public demo account: anyone can log in as it, so it never gets the secret back.
export async function getOne(req, res) {
  const project = await projectService.getOwnedProject(req.params.projectId, req.user._id, {
    withSecret: req.user.email !== env.demoEmail,
  });
  res.json({ project });
}

export async function remove(req, res) {
  // The public demo account is shared by every visitor, so it must not lose its data.
  if (req.user.email === env.demoEmail) {
    throw new ApiError(403, 'The demo account cannot delete projects. Create your own account to try it.');
  }
  await projectService.deleteProject(req.params.projectId, req.user._id);
  res.status(204).end();
}
