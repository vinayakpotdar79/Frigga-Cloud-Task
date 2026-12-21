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

export const statsApi = {
  summary: (projectId, days) =>
    client.get(`/api/projects/${projectId}/stats/summary`, { params: { days } }).then((r) => r.data),
  trend: (projectId, days) =>
    client
      .get(`/api/projects/${projectId}/stats/duration-trend`, { params: { days } })
      .then((r) => r.data.points),
  workflows: (projectId, days) =>
    client
      .get(`/api/projects/${projectId}/stats/workflows`, { params: { days } })
      .then((r) => r.data.workflows),
  flaky: (projectId, days) =>
    client.get(`/api/projects/${projectId}/stats/flaky`, { params: { days } }).then((r) => r.data.flaky),
};
