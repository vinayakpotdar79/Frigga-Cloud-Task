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

  it.each([
    ['id is a string', { id: '1001' }],
    ['id is a float', { id: 10.5 }],
    ['name is an object', { name: { $ne: null } }],
    ['name is a number', { name: 7 }],
    ['head_sha is an object', { head_sha: { $gt: '' } }],
    ['head_sha is a number', { head_sha: 123 }],
  ])('rejects a payload when %s', (_label, override) => {
    expect(() => parseWorkflowRun(workflowRunPayload(override))).toThrow(/valid workflow_run/);
  });

  it.each([
    ['missing', undefined],
    ['null', null],
    ['an empty string', ''],
  ])('rejects a payload when head_sha is %s', (_label, value) => {
    const payload = workflowRunPayload({ head_sha: value });
    expect(() => parseWorkflowRun(payload)).toThrow(/valid workflow_run/);
  });

  it.each([
    ['an object', { $gt: 0 }],
    ['a string', '2'],
    ['a float', 1.5],
    ['zero', 0],
    ['negative', -1],
  ])('rejects run_attempt that is %s', (_label, value) => {
    expect(() => parseWorkflowRun(workflowRunPayload({ run_attempt: value }))).toThrow(
      /run_attempt/
    );
  });

  it('defaults a missing run_attempt to 1 and keeps a valid one', () => {
    expect(parseWorkflowRun(workflowRunPayload({ run_attempt: undefined })).runAttempt).toBe(1);
    expect(parseWorkflowRun(workflowRunPayload({ run_attempt: 3 })).runAttempt).toBe(3);
  });

  it.each([
    ['head_branch', { head_branch: { a: 1 } }, /head_branch/],
    ['event', { event: { a: 1 } }, /event/],
    ['actor.login', { actor: { login: { a: 1 } } }, /actor\.login/],
    ['conclusion', { conclusion: { a: 1 } }, /conclusion/],
    ['html_url', { html_url: ['x'] }, /html_url/],
    ['head_branch as a number', { head_branch: 5 }, /head_branch/],
  ])('rejects a non-string %s with a 400, not a database cast error', (_label, override, message) => {
    let error;
    try {
      parseWorkflowRun(workflowRunPayload(override));
    } catch (e) {
      error = e;
    }
    expect(error?.status).toBe(400);
    expect(error.message).toMatch(message);
  });

  it('turns null or missing optional strings into empty strings', () => {
    const parsed = parseWorkflowRun(
      workflowRunPayload({
        head_branch: null,
        event: undefined,
        conclusion: null,
        html_url: '',
        actor: null,
      })
    );
    expect(parsed).toMatchObject({ branch: '', event: '', conclusion: '', htmlUrl: '', actor: '' });
    expect(parsed.status).toBe('other');
  });

  it.each([
    ['updated_at is null', { updated_at: null }],
    ['updated_at is 0', { updated_at: 0 }],
    ['updated_at is true', { updated_at: true }],
    ['run_started_at is 0', { run_started_at: 0 }],
    ['run_started_at is true', { run_started_at: true }],
    ['run_started_at and created_at are both null', { run_started_at: null, created_at: null }],
  ])('rejects timestamps that are not ISO strings (%s)', (_label, override) => {
    expect(() => parseWorkflowRun(workflowRunPayload(override))).toThrow(/timestamps/);
  });

  it('falls back to created_at when run_started_at is null', () => {
    const parsed = parseWorkflowRun(
      workflowRunPayload({ run_started_at: null, created_at: '2026-01-10T10:01:00Z' })
    );
    expect(parsed.startedAt.toISOString()).toBe('2026-01-10T10:01:00.000Z');
    expect(parsed.durationSec).toBe(90);
  });

  it('rejects a run_started_at more than 24 hours in the future, accepts a little skew', () => {
    const hour = 3600 * 1000;
    const at = (offset) => new Date(Date.now() + offset).toISOString();

    expect(() =>
      parseWorkflowRun(
        workflowRunPayload({ run_started_at: at(25 * hour), updated_at: at(25 * hour + 60_000) })
      )
    ).toThrow(/future/);

    const ok = parseWorkflowRun(
      workflowRunPayload({ run_started_at: at(23 * hour), updated_at: at(23 * hour + 60_000) })
    );
    expect(ok.durationSec).toBe(60);
  });

  it('never returns a negative duration', () => {
    const payload = workflowRunPayload({
      run_started_at: '2026-01-10T10:05:00Z',
      updated_at: '2026-01-10T10:00:00Z',
    });
    expect(parseWorkflowRun(payload).durationSec).toBe(0);
  });
});
