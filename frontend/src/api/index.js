import client from './client.js';

// Thin wrappers: one function per backend endpoint.
export const authApi = {
  register: (data) => client.post('/api/auth/register', data).then((r) => r.data),
  login: (data) => client.post('/api/auth/login', data).then((r) => r.data),
  me: () => client.get('/api/auth/me').then((r) => r.data),
};

export const projectsApi = {
  list: () => client.get('/api/projects').then((r) => r.data.projects),
  get: (id) => client.get(`/api/projects/${id}`).then((r) => r.data.project),
  create: (data) => client.post('/api/projects', data).then((r) => r.data.project),
  remove: (id) => client.delete(`/api/projects/${id}`),
};

export const runsApi = {
  list: (projectId, params) =>
    client.get(`/api/projects/${projectId}/runs`, { params }).then((r) => r.data),
};

// An empty branch means "all branches", so it is left out of the request.
const statsParams = (days, branch) => ({ days, ...(branch && { branch }) });

export const statsApi = {
  summary: (projectId, days, branch) =>
    client
      .get(`/api/projects/${projectId}/stats/summary`, { params: statsParams(days, branch) })
      .then((r) => r.data),
  trend: (projectId, days, branch) =>
    client
      .get(`/api/projects/${projectId}/stats/duration-trend`, { params: statsParams(days, branch) })
      .then((r) => r.data.points),
  workflows: (projectId, days, branch) =>
    client
      .get(`/api/projects/${projectId}/stats/workflows`, { params: statsParams(days, branch) })
      .then((r) => r.data.workflows),
  flaky: (projectId, days, branch) =>
    client
      .get(`/api/projects/${projectId}/stats/flaky`, { params: statsParams(days, branch) })
      .then((r) => r.data.flaky),
  // Always lists every branch in the window, so it takes no branch.
  branches: (projectId, days) =>
    client
      .get(`/api/projects/${projectId}/stats/branches`, { params: { days } })
      .then((r) => r.data.branches),
};
