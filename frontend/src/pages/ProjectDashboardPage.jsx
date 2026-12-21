import { useState, useMemo, useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { projectsApi, runsApi, statsApi } from '../api/index.js';
import useFetch from '../hooks/useFetch.js';
import Spinner from '../components/Spinner.jsx';
import ErrorMessage from '../components/ErrorMessage.jsx';
import StatCard from '../components/StatCard.jsx';
import RunStrip from '../components/RunStrip.jsx';
import DurationChart from '../components/DurationChart.jsx';
import WorkflowTable from '../components/WorkflowTable.jsx';
import FlakyTable from '../components/FlakyTable.jsx';
import RunsTable from '../components/RunsTable.jsx';
import WebhookSetup from '../components/WebhookSetup.jsx';
import { formatDuration, formatPercent, healthVerdict } from '../utils/format.js';

const RANGES = [7, 30, 90];
const STRIP_LENGTH = 60;
const WORKFLOW_STRIP_LENGTH = 24;

export default function ProjectDashboardPage() {
  const { projectId } = useParams();
  const [days, setDays] = useState(30);
  const [showSetup, setShowSetup] = useState(false);
  const [branch, setBranch] = useState(''); // '' = all branches

  // Another project has other branches, so start from "All branches" again.
  useEffect(() => setBranch(''), [projectId]);

  const project = useFetch(() => projectsApi.get(projectId), [projectId]);
  const branches = useFetch(() => statsApi.branches(projectId, days), [projectId, days]);
  const summary = useFetch(() => statsApi.summary(projectId, days, branch), [projectId, days, branch]);
  const trend = useFetch(() => statsApi.trend(projectId, days, branch), [projectId, days, branch]);
  const workflows = useFetch(() => statsApi.workflows(projectId, days, branch), [projectId, days, branch]);
  const flaky = useFetch(() => statsApi.flaky(projectId, days, branch), [projectId, days, branch]);
  const recent = useFetch(
    () => runsApi.list(projectId, { limit: 100, ...(branch && { branch }) }),
    [projectId, branch]
  );

  // Keep the selected branch in the list even if it has no runs in a newly chosen range,
  // otherwise the select would silently jump back to "All branches" while still filtering.
  const branchOptions = useMemo(() => {
    const list = branches.data || [];
    return branch && !list.includes(branch) ? [...list, branch] : list;
  }, [branches.data, branch]);

  // Newest-first list from the API -> oldest-first strips (reads left to right).
  const heroRuns = useMemo(
    () => (recent.data ? recent.data.runs.slice(0, STRIP_LENGTH).reverse() : []),
    [recent.data]
  );
  const strips = useMemo(() => {
    const byWorkflow = {};
    for (const run of recent.data?.runs || []) {
      (byWorkflow[run.workflowName] ||= []).push(run);
    }
    for (const name of Object.keys(byWorkflow)) {
      byWorkflow[name] = byWorkflow[name].slice(0, WORKFLOW_STRIP_LENGTH).reverse();
    }
    return byWorkflow;
  }, [recent.data]);

  if (project.loading) return <Spinner />;
  if (project.error) {
    return (
      <>
        <ErrorMessage message={project.error} />
        <Link to="/projects">Back to projects</Link>
      </>
    );
  }

  const s = summary.data;
  const verdict = healthVerdict(s?.successRate);
  const reloadAll = () => {
    branches.reload();
    summary.reload();
    trend.reload();
    workflows.reload();
    flaky.reload();
    recent.reload();
  };

  return (
    <>
      <section className="hero">
        <div className="hero-top">
          <div>
            <Link to="/projects" className="hero-back">
              Projects
            </Link>
            <h1 className="hero-title">{project.data.name}</h1>
            <p className="hero-repo">{project.data.repoFullName}</p>
          </div>
          <div className="hero-controls">
            <div className="segmented" role="group" aria-label="Time range">
              {RANGES.map((r) => (
                <button key={r} className={r === days ? 'active' : ''} aria-pressed={r === days} onClick={() => setDays(r)}>
                  {r} days
                </button>
              ))}
            </div>
            <select value={branch} onChange={(e) => setBranch(e.target.value)} aria-label="Filter by branch">
              <option value="">All branches</option>
              {branchOptions.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
            <button className="btn btn-onDark" onClick={reloadAll}>
              Refresh
            </button>
            <button className="btn btn-onDark" onClick={() => setShowSetup(!showSetup)} aria-expanded={showSetup}>
              Connect GitHub
            </button>
          </div>
        </div>

        <ErrorMessage message={summary.error} onRetry={summary.reload} />
        {summary.loading && !s && <Spinner label="Loading statistics..." />}

        {s && (
          <div className="hero-body">
            <div className="hero-verdict">
              <div className={`verdict verdict-${verdict.tone}`}>{verdict.label}</div>
              <div className={`hero-number tone-${verdict.tone}`}>{formatPercent(s.successRate)}</div>
              <p className="hero-caption">
                of finished runs passed in the last {s.days} days
                {branch && ` on ${branch}`}
                {s.successRate != null && ` (${s.success} passed, ${s.failure} failed)`}
              </p>
            </div>
            <div className="hero-figures">
              <StatCard label="Runs" value={s.totalRuns} />
              <StatCard label="Average duration" value={formatDuration(s.avgDurationSec)} />
              <StatCard
                label="Flaky workflows"
                value={flaky.data ? flaky.data.length : '-'}
                tone={flaky.data?.length ? 'flaky' : 'neutral'}
              />
            </div>
          </div>
        )}

        {s && s.totalRuns > 0 && heroRuns.length > 0 && (
          <div className="hero-strip">
            <RunStrip runs={heroRuns} size="lg" animate label="Last runs, oldest to newest" />
            <p className="strip-legend">
              Last {heroRuns.length} runs, oldest to newest.
              <span className="legend-dot dot-pass" /> passed <span className="legend-dot dot-fail" /> failed{' '}
              <span className="legend-dot dot-rerun" /> passed on re-run
            </p>
          </div>
        )}
      </section>

      {showSetup && (
        <section className="sheet">
          <h2 className="sheet-title">Connect GitHub</h2>
          <WebhookSetup project={project.data} />
        </section>
      )}

      {s && s.totalRuns === 0 && branch && (
        <section className="sheet empty-state">
          <h2 className="sheet-title">No runs on {branch}</h2>
          <p>
            Nothing ran on this branch in the last {s.days} days. Pick another branch or choose{' '}
            <b>All branches</b>.
          </p>
        </section>
      )}

      {s && s.totalRuns === 0 && !branch && (
        <section className="sheet empty-state">
          <h2 className="sheet-title">No runs yet</h2>
          <p>
            Open <b>Connect GitHub</b> and add the webhook. Runs appear here as soon as a workflow finishes.
            For demo data, run <code>npm run seed</code> in the backend.
          </p>
        </section>
      )}

      <section className="sheet">
        <h2 className="sheet-title">Runs and duration per day</h2>
        <ErrorMessage message={trend.error} onRetry={trend.reload} />
        {trend.loading && !trend.data ? <Spinner /> : trend.data && <DurationChart points={trend.data} />}
      </section>

      <section className="sheet">
        <h2 className="sheet-title">Workflows</h2>
        <ErrorMessage message={workflows.error} onRetry={workflows.reload} />
        {workflows.data && <WorkflowTable workflows={workflows.data} strips={strips} />}
      </section>

      <section className="sheet">
        <h2 className="sheet-title">Flaky workflows</h2>
        <p className="sheet-note">
          A workflow is flaky when the same commit has both a failed and a passed run. That usually means a
          re-run fixed it without any code change.
        </p>
        <ErrorMessage message={flaky.error} onRetry={flaky.reload} />
        {flaky.data && <FlakyTable flaky={flaky.data} />}
      </section>

      <section className="sheet">
        <h2 className="sheet-title">Recent runs</h2>
        <RunsTable
          projectId={projectId}
          branch={branch}
          workflowNames={workflows.data?.map((w) => w.workflow) || []}
        />
      </section>
    </>
  );
}
