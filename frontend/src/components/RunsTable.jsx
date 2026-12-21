import { useState, useEffect } from 'react';
import { runsApi } from '../api/index.js';
import useFetch from '../hooks/useFetch.js';
import StatusBadge from './StatusBadge.jsx';
import Spinner from './Spinner.jsx';
import ErrorMessage from './ErrorMessage.jsx';
import { formatDuration, shortSha, timeAgo } from '../utils/format.js';

const PAGE_SIZE = 10;

// branch comes from the dashboard's branch dropdown ('' = all branches).
export default function RunsTable({ projectId, workflowNames, branch = '' }) {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [workflow, setWorkflow] = useState('');

  // A different branch is a different list, so go back to page 1 (status/workflow filters stay).
  useEffect(() => setPage(1), [branch]);

  const { data, loading, error, reload } = useFetch(
    () =>
      runsApi.list(projectId, {
        page,
        limit: PAGE_SIZE,
        ...(status && { status }),
        ...(workflow && { workflow }),
        ...(branch && { branch }),
      }),
    [projectId, page, status, workflow, branch]
  );

  // Changing a filter always goes back to page 1.
  const changeFilter = (setter) => (e) => {
    setter(e.target.value);
    setPage(1);
  };

  return (
    <div>
      <div className="filters">
        <select value={status} onChange={changeFilter(setStatus)} aria-label="Filter by status">
          <option value="">All statuses</option>
          <option value="success">Success</option>
          <option value="failure">Failed</option>
          <option value="cancelled">Cancelled</option>
        </select>
        <select value={workflow} onChange={changeFilter(setWorkflow)} aria-label="Filter by workflow">
          <option value="">All workflows</option>
          {workflowNames.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </div>

      <ErrorMessage message={error} onRetry={reload} />
      {loading && !data && <Spinner />}

      {data && (
        <>
          {data.runs.length === 0 ? (
            <p className="empty">No runs match these filters.</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Workflow</th>
                    <th>Status</th>
                    <th>Branch</th>
                    <th>Commit</th>
                    <th className="num">Duration</th>
                    <th>Started</th>
                  </tr>
                </thead>
                <tbody>
                  {data.runs.map((run) => (
                    <tr key={run._id}>
                      <td>
                        {run.htmlUrl ? (
                          <a href={run.htmlUrl} target="_blank" rel="noreferrer">
                            {run.workflowName}
                          </a>
                        ) : (
                          run.workflowName
                        )}
                        {run.runAttempt > 1 && <span className="attempt"> attempt {run.runAttempt}</span>}
                      </td>
                      <td>
                        <StatusBadge status={run.status} />
                      </td>
                      <td>{run.branch}</td>
                      <td>
                        <code className="sha">{shortSha(run.commitSha)}</code>
                      </td>
                      <td className="num">{formatDuration(run.durationSec)}</td>
                      <td>{timeAgo(run.startedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="pager">
            <button className="btn btn-small" disabled={page <= 1} onClick={() => setPage(page - 1)}>
              Previous
            </button>
            <span>
              Page {data.page} of {data.totalPages} ({data.total} runs)
            </span>
            <button
              className="btn btn-small"
              disabled={page >= data.totalPages}
              onClick={() => setPage(page + 1)}
            >
              Next
            </button>
          </div>
        </>
      )}
    </div>
  );
}
