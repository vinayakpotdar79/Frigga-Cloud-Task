import RunStrip from './RunStrip.jsx';
import Logo from './Logo.jsx';

// Fixed pattern so the preview looks the same on every visit. p = passed, f = failed, r = passed on re-run.
const PATTERN = 'ppppfpppprpppppfppppppprpppfpppppppfpprp';
const PREVIEW_RUNS = [...PATTERN].map((c, i) => ({
  _id: i,
  workflowName: 'CI',
  status: c === 'f' ? 'failure' : 'success',
  runAttempt: c === 'r' ? 2 : 1,
  durationSec: 120 + ((i * 37) % 90),
  commitSha: '',
}));

// Two-column frame for login and register: product pitch on the left, form on the right.
export default function AuthShell({ children }) {
  return (
    <div className="auth-shell">
      <aside className="auth-aside">
        <div className="auth-brand">
          <Logo light />
          <span>BuildPulse</span>
        </div>

        <div className="auth-pitch">
          <h1 className="auth-headline">Know which builds you can trust.</h1>
          <p className="auth-sub">
            BuildPulse records every GitHub Actions run and shows what is slow, what keeps failing, and what
            only passes when you run it twice.
          </p>

          <div className="preview" aria-hidden="true">
            <div className="preview-head">
              <span className="preview-repo">acme/storefront</span>
              <span className="preview-verdict">Healthy</span>
            </div>
            <div className="preview-main">
              <span className="preview-number">92.4%</span>
              <span className="preview-caption">of runs passed in the last 30 days</span>
            </div>
            <RunStrip runs={PREVIEW_RUNS} size="lg" animate label="Example run history" />
            <div className="preview-foot">
              <span>
                <b>4m 12s</b> average
              </span>
              <span>
                <b className="preview-flaky">2</b> flaky workflows
              </span>
            </div>
          </div>
        </div>

        <p className="auth-legend">
          <span className="legend-dot dot-pass" /> passed <span className="legend-dot dot-fail" /> failed{' '}
          <span className="legend-dot dot-rerun" /> passed on re-run (flaky signal)
        </p>
      </aside>
      <section className="auth-main">{children}</section>
    </div>
  );
}
