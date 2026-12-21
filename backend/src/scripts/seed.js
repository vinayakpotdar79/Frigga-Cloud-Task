// Fills the database with a demo user, a project and ~30 days of realistic runs,
// including a deliberately flaky workflow, so the dashboard has something to show.
//   npm run seed
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { connectDb, disconnectDb } from '../config/db.js';
import { User } from '../modules/auth/user.model.js';
import { Project } from '../modules/projects/project.model.js';
import { Run } from '../modules/runs/run.model.js';

const DEMO = { name: 'Demo User', email: 'demo@buildpulse.dev', password: 'Demo@1234' };
const REPO = 'acme/storefront';

// name, typical duration (s), chance a commit fails first try, chance a failure is flaky (passes on re-run)
const WORKFLOWS = [
  { name: 'CI', base: 180, failRate: 0.12, flakyShare: 0.2 },
  { name: 'Integration Tests', base: 420, failRate: 0.3, flakyShare: 0.7 }, // the flaky one
  { name: 'Lint', base: 45, failRate: 0.05, flakyShare: 0 },
  { name: 'Deploy', base: 300, failRate: 0.08, flakyShare: 0 },
];
const BRANCHES = ['main', 'main', 'main', 'develop', 'feature/cart', 'feature/login'];
const ACTORS = ['octocat', 'priya', 'sam', 'lee'];

const rand = (min, max) => min + Math.random() * (max - min);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

function buildRuns(projectId) {
  const runs = [];
  let runId = 5000;
  const DAY = 24 * 60 * 60 * 1000;

  for (let day = 29; day >= 0; day--) {
    const commitsToday = Math.floor(rand(3, 9));
    for (let c = 0; c < commitsToday; c++) {
      const sha = crypto.randomBytes(20).toString('hex');
      const branch = pick(BRANCHES);
      const actor = pick(ACTORS);
      // Always in the past: day 0 = earlier today, at least 30 minutes ago.
      const commitTime = Date.now() - day * DAY - rand(0.03, 0.95) * DAY;
      // Pipelines slowly get slower over the month, so the trend chart shows something.
      const slowdown = 1 + ((29 - day) / 29) * 0.25;

      for (const wf of WORKFLOWS) {
        if (wf.name === 'Deploy' && branch !== 'main') continue;
        const startedAt = new Date(commitTime + rand(0, 120) * 1000);
        const duration = Math.round(wf.base * slowdown * rand(0.8, 1.25));
        const id = ++runId;
        const failed = Math.random() < wf.failRate;
        const make = (attempt, status, offsetSec) => {
          const s = new Date(startedAt.getTime() + offsetSec * 1000);
          return {
            project: projectId,
            runId: id,
            runAttempt: attempt,
            workflowName: wf.name,
            branch,
            commitSha: sha,
            event: branch === 'main' ? 'push' : 'pull_request',
            actor,
            conclusion: status,
            status,
            startedAt: s,
            completedAt: new Date(s.getTime() + duration * 1000),
            durationSec: duration,
            htmlUrl: `https://github.com/${REPO}/actions/runs/${id}`,
          };
        };

        if (!failed) {
          runs.push(make(1, 'success', 0));
        } else {
          runs.push(make(1, 'failure', 0));
          // A flaky failure: re-run on the same commit with no code change, and it passes.
          if (Math.random() < wf.flakyShare) runs.push(make(2, 'success', duration + 60));
        }
      }
    }
  }
  return runs;
}

async function main() {
  await connectDb(env.mongoUri);

  let user = await User.findOne({ email: DEMO.email });
  if (!user) {
    user = await User.create({
      name: DEMO.name,
      email: DEMO.email,
      passwordHash: await bcrypt.hash(DEMO.password, 10),
    });
  }

  let project = await Project.findOne({ owner: user._id, repoFullName: REPO });
  if (!project) {
    project = await Project.create({
      owner: user._id,
      name: 'Storefront (demo)',
      repoFullName: REPO,
      webhookSecret: crypto.randomBytes(24).toString('hex'),
    });
  }

  await Run.deleteMany({ project: project._id });
  const runs = buildRuns(project._id);
  await Run.insertMany(runs);

  console.log(`Seeded ${runs.length} runs for ${REPO}`);
  console.log(`Login: ${DEMO.email} / ${DEMO.password}`);
  await disconnectDb();
}

main().catch(async (err) => {
  console.error('Seed failed:', err.message);
  await mongoose.disconnect();
  process.exit(1);
});
