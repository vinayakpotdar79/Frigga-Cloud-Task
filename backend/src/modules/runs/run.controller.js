import * as runService from './run.service.js';

export async function list(req, res) {
  const result = await runService.listRuns(req.project._id, req.valid.query);
  res.json(result);
}
