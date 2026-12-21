import * as statsService from './stats.service.js';

export async function summary(req, res) {
  res.json(await statsService.getSummary(req.project._id, req.valid.query.days));
}

export async function durationTrend(req, res) {
  const { days } = req.valid.query;
  res.json({ days, points: await statsService.getDurationTrend(req.project._id, days) });
}

export async function workflows(req, res) {
  const { days } = req.valid.query;
  res.json({ days, workflows: await statsService.getWorkflowStats(req.project._id, days) });
}

export async function flaky(req, res) {
  const { days } = req.valid.query;
  res.json({ days, flaky: await statsService.getFlakyWorkflows(req.project._id, days) });
}
