// Sends a correctly signed fake GitHub "workflow_run" webhook to a running API.
// Lets you demo the full flow without GitHub or a public tunnel.
//   node src/scripts/send-test-webhook.js <projectId> <secret> <owner/repo> [success|failure] [attempt] [sha]
import { computeSignature } from '../modules/webhooks/signature.js';

const [projectId, secret, repo, conclusion = 'success', attempt = '1', sha = 'demo' + Date.now()] =
  process.argv.slice(2);
const baseUrl = process.env.API_URL || 'http://localhost:5000';

if (!projectId || !secret || !repo) {
  console.error('Usage: node src/scripts/send-test-webhook.js <projectId> <secret> <owner/repo> [conclusion] [attempt] [sha]');
  process.exit(1);
}

const now = Date.now();
const payload = JSON.stringify({
  action: 'completed',
  repository: { full_name: repo },
  workflow_run: {
    id: Number(String(now).slice(-9)),
    run_attempt: Number(attempt),
    name: 'CI',
    head_branch: 'main',
    head_sha: sha,
    event: 'push',
    conclusion,
    run_started_at: new Date(now - 95_000).toISOString(),
    updated_at: new Date(now).toISOString(),
    html_url: `https://github.com/${repo}/actions`,
    actor: { login: 'demo-bot' },
  },
});

const res = await fetch(`${baseUrl}/api/webhooks/github/${projectId}`, {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'X-GitHub-Event': 'workflow_run',
    'X-Hub-Signature-256': computeSignature(payload, secret),
  },
  body: payload,
});
console.log(res.status, await res.text());
