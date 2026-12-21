import { Link } from 'react-router-dom';
import { statsApi } from '../api/index.js';
import useFetch from '../hooks/useFetch.js';
import { formatDuration, formatPercent, rateTone } from '../utils/format.js';

// One tracked repository with its 30 day health.
export default function ProjectRow({ project, onDelete }) {
  const { data: s, loading } = useFetch(() => statsApi.summary(project._id, 30), [project._id]);

  return (
    <li className="project-row">
      <div className="project-main">
        <Link to={`/projects/${project._id}`} className="project-name">
          {project.name}
        </Link>
        <span className="project-repo">{project.repoFullName}</span>
      </div>
      <div className="project-figure">
        {loading ? (
          <span className="muted-cell">...</span>
        ) : s && s.totalRuns > 0 ? (
          <>
            <span className={`project-rate rate-${rateTone(s.successRate)}`}>{formatPercent(s.successRate)}</span>
            <span className="project-sub">
              {s.totalRuns} runs, {formatDuration(s.avgDurationSec)} average
            </span>
          </>
        ) : (
          <span className="muted-cell">No runs yet</span>
        )}
      </div>
      <div className="project-actions">
        <Link className="btn btn-small" to={`/projects/${project._id}`}>
          Open
        </Link>
        <button className="btn btn-small btn-danger" onClick={() => onDelete(project)}>
          Delete
        </button>
      </div>
    </li>
  );
}
