import { runTone, formatDuration, shortSha } from '../utils/format.js';

const TONE_LABEL = {
  success: 'passed',
  failure: 'failed',
  cancelled: 'cancelled',
  other: 'skipped',
  rerun: 'passed on re-run',
};

// One tick per run, oldest on the left. `runs` must be oldest -> newest.
export default function RunStrip({ runs, size = 'sm', animate = false, label = 'Run history' }) {
  if (!runs.length) return <span className="strip-empty">No runs</span>;
  return (
    <div className={`strip strip-${size}${animate ? ' strip-animate' : ''}`} role="img" aria-label={label}>
      {runs.map((run, i) => (
        <span
          key={run._id || i}
          className={`tick tick-${runTone(run)}`}
          style={animate ? { animationDelay: `${i * 14}ms` } : undefined}
          title={`${run.workflowName} ${TONE_LABEL[runTone(run)]} - ${formatDuration(run.durationSec)} - ${shortSha(run.commitSha)}`}
        />
      ))}
    </div>
  );
}
