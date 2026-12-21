import { getOwnedProject } from './project.service.js';

// For nested routes like /projects/:projectId/runs.
// Loads the project, checks the logged-in user owns it, and exposes it as req.project.
export async function loadOwnedProject(req, _res, next) {
  req.project = await getOwnedProject(req.params.projectId, req.user._id);
  next();
}
