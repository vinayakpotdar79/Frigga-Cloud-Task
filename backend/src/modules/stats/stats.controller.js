import * as statsService from './stats.service.js';

export async function summary(req, res) {
  const { days, branch } = req.valid.query;
  res.json(await statsService.getSummary(req.project._id, days, branch));
}

export async function durationTrend(req, res) {
  const { days, branch } = req.valid.query;
  res.json({ days, points: await statsService.getDurationTrend(req.project._id, days, branch) });
}

export async function workflows(req, res) {
  const { days, branch } = req.valid.query;
  res.json({ days, workflows: await statsService.getWorkflowStats(req.project._id, days, branch) });
}

export async function flaky(req, res) {
  const { days, branch } = req.valid.query;
  res.json({ days, flaky: await statsService.getFlakyWorkflows(req.project._id, days, branch) });
}

// Lists branches, so it ignores any branch filter in the query.
export async function branches(req, res) {
  const { days } = req.valid.query;
  res.json({ days, branches: await statsService.getBranches(req.project._id, days) });
}
