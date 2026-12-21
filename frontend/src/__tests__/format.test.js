import { describe, it, expect } from 'vitest';
import { formatDuration, formatPercent, rateTone, shortSha, timeAgo } from '../utils/format.js';

describe('formatDuration', () => {
  it.each([
    [null, '-'],
    [0, '0s'],
    [45, '45s'],
    [245, '4m 05s'],
    [3720, '1h 02m'],
  ])('%s -> %s', (input, expected) => {
    expect(formatDuration(input)).toBe(expected);
  });
});

describe('formatPercent / shortSha / rateTone', () => {
  it('formats percent and handles null', () => {
    expect(formatPercent(85.8)).toBe('85.8%');
    expect(formatPercent(null)).toBe('-');
  });
  it('shortens a sha to 7 chars', () => {
    expect(shortSha('abcdef1234567')).toBe('abcdef1');
    expect(shortSha('')).toBe('');
  });
  it('picks a tone from the success rate', () => {
    expect(rateTone(95)).toBe('good');
    expect(rateTone(80)).toBe('warn');
    expect(rateTone(50)).toBe('bad');
    expect(rateTone(null)).toBe('muted');
  });
});

describe('timeAgo', () => {
  const now = new Date('2026-01-10T12:00:00Z').getTime();
  it('formats relative times', () => {
    expect(timeAgo('2026-01-10T11:59:50Z', now)).toBe('just now');
    expect(timeAgo('2026-01-10T11:30:00Z', now)).toBe('30m ago');
    expect(timeAgo('2026-01-10T09:00:00Z', now)).toBe('3h ago');
    expect(timeAgo('2026-01-07T12:00:00Z', now)).toBe('3d ago');
  });
});

import { runTone, healthVerdict } from '../utils/format.js';

describe('runTone', () => {
  it('marks a success on attempt 2+ as a re-run (flaky signal)', () => {
    expect(runTone({ status: 'success', runAttempt: 1 })).toBe('success');
    expect(runTone({ status: 'success', runAttempt: 2 })).toBe('rerun');
    expect(runTone({ status: 'failure', runAttempt: 2 })).toBe('failure');
  });
});

describe('healthVerdict', () => {
  it('maps success rate to a label and tone', () => {
    expect(healthVerdict(95)).toMatchObject({ label: 'Healthy', tone: 'good' });
    expect(healthVerdict(80)).toMatchObject({ label: 'Needs attention', tone: 'warn' });
    expect(healthVerdict(40)).toMatchObject({ label: 'Unhealthy', tone: 'bad' });
    expect(healthVerdict(null).tone).toBe('muted');
  });
});
