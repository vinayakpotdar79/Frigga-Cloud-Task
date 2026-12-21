// "1h 02m", "4m 05s", "45s". Handles null for "no data yet".
export function formatDuration(totalSec) {
  if (totalSec == null || Number.isNaN(totalSec)) return '-';
  const sec = Math.round(totalSec);
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
  if (m > 0) return `${m}m ${String(s).padStart(2, '0')}s`;
  return `${s}s`;
}

export function formatPercent(value) {
  return value == null ? '-' : `${value}%`;
}

export function shortSha(sha) {
  return sha ? sha.slice(0, 7) : '';
}

export function timeAgo(dateInput, now = Date.now()) {
  const diffSec = Math.max(0, Math.round((now - new Date(dateInput).getTime()) / 1000));
  if (diffSec < 60) return 'just now';
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min}m ago`;
  const hours = Math.floor(min / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

// Colour class for a success rate: green >= 90, amber >= 75, red below.
export function rateTone(rate) {
  if (rate == null) return 'muted';
  if (rate >= 90) return 'good';
  if (rate >= 75) return 'warn';
  return 'bad';
}

// Outcome of one run for the history strip. A success on attempt 2+ is a "re-run":
// it failed before on the same commit, which is the flaky signal.
export function runTone(run) {
  if (run.status === 'success' && run.runAttempt > 1) return 'rerun';
  return run.status;
}

export function healthVerdict(rate) {
  if (rate == null) return { label: 'No finished runs yet', tone: 'muted' };
  if (rate >= 90) return { label: 'Healthy', tone: 'good' };
  if (rate >= 75) return { label: 'Needs attention', tone: 'warn' };
  return { label: 'Unhealthy', tone: 'bad' };
}
