import crypto from 'node:crypto';
import { Project } from './project.model.js';
import { Run } from '../runs/run.model.js';
import { ApiError } from '../../utils/ApiError.js';
import { assertObjectId } from '../../utils/objectId.js';

export async function createProject(ownerId, { name, repoFullName }) {
  const exists = await Project.findOne({ owner: ownerId, repoFullName });
  if (exists) throw ApiError.conflict('You already track this repository');

  const webhookSecret = crypto.randomBytes(24).toString('hex');
  const project = await Project.create({ owner: ownerId, name, repoFullName, webhookSecret });
  return Project.findById(project._id).select('+webhookSecret');
}

export function listProjects(ownerId) {
  return Project.find({ owner: ownerId }).sort({ createdAt: -1 });
}

// Returns the project only if it belongs to the user, otherwise 404 (do not reveal it exists).
export async function getOwnedProject(projectId, ownerId, { withSecret = false } = {}) {
  assertObjectId(projectId, 'Project');
  const query = Project.findOne({ _id: projectId, owner: ownerId });
  if (withSecret) query.select('+webhookSecret');
  const project = await query;
  if (!project) throw ApiError.notFound('Project not found');
  return project;
}

export async function deleteProject(projectId, ownerId) {
  const project = await getOwnedProject(projectId, ownerId);
  await Run.deleteMany({ project: project._id });
  await project.deleteOne();
}
