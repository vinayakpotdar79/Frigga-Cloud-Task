import { describe, it, expect } from 'vitest';
import { computeSignature, verifySignature } from '../src/modules/webhooks/signature.js';
import { normaliseStatus, parseWorkflowRun } from '../src/modules/webhooks/webhook.service.js';
import { workflowRunPayload } from './helpers.js';

describe('verifySignature', () => {
  const body = Buffer.from('{"a":1}');
  const secret = 's3cret';

  it('accepts a correct signature', () => {
    expect(verifySignature(body, computeSignature(body, secret), secret)).toBe(true);
  });

  it('rejects a signature made with another secret', () => {
    expect(verifySignature(body, computeSignature(body, 'other'), secret)).toBe(false);
  });

  it('rejects a tampered body', () => {
    const sig = computeSignature(body, secret);
    expect(verifySignature(Buffer.from('{"a":2}'), sig, secret)).toBe(false);
  });

  it('rejects missing or wrong-length headers without throwing', () => {
    expect(verifySignature(body, undefined, secret)).toBe(false);
    expect(verifySignature(body, 'sha256=short', secret)).toBe(false);
  });
});

describe('normaliseStatus', () => {
  it.each([
    ['success', 'success'],
    ['failure', 'failure'],
    ['timed_out', 'failure'],
    ['startup_failure', 'failure'],
    ['cancelled', 'cancelled'],
    ['skipped', 'other'],
    ['', 'other'],
    [null, 'other'],
  ])('%s -> %s', (input, expected) => {
    expect(normaliseStatus(input)).toBe(expected);
  });
});

describe('parseWorkflowRun', () => {
  it('extracts fields and computes duration in seconds', () => {
    const parsed = parseWorkflowRun(workflowRunPayload());
    expect(parsed).toMatchObject({
      runId: 1001,
      runAttempt: 1,
      workflowName: 'CI',
      branch: 'main',
      commitSha: 'abc123',
      status: 'success',
      durationSec: 150,
      actor: 'octocat',
    });
  });

  it('throws on a payload without workflow_run', () => {
    expect(() => parseWorkflowRun({})).toThrow(/workflow_run/);
  });

  it('throws on invalid timestamps', () => {
    const payload = workflowRunPayload({ updated_at: 'not-a-date' });
    expect(() => parseWorkflowRun(payload)).toThrow(/timestamps/);
  });

  it('never returns a negative duration', () => {
    const payload = workflowRunPayload({
      run_started_at: '2026-01-10T10:05:00Z',
      updated_at: '2026-01-10T10:00:00Z',
    });
    expect(parseWorkflowRun(payload).durationSec).toBe(0);
  });
});
