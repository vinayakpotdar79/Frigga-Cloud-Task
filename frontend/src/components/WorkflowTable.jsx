import RunStrip from './RunStrip.jsx';
import { formatDuration, formatPercent, rateTone, timeAgo } from '../utils/format.js';

// `strips` maps workflow name -> runs (oldest first) for the small history strip.
export default function WorkflowTable({ workflows, strips = {} }) {
  if (!workflows.length) return <p className="empty">No workflow data yet.</p>;
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Workflow</th>
            <th>Recent runs</th>
            <th className="num">Success rate</th>
            <th className="num">Average duration</th>
            <th className="num">Last run</th>
          </tr>
        </thead>
        <tbody>
          {workflows.map((w) => (
            <tr key={w.workflow}>
              <td className="strong">{w.workflow}</td>
              <td>
                <RunStrip runs={strips[w.workflow] || []} label={`${w.workflow} recent runs`} />
              </td>
              <td className={`num rate-${rateTone(w.successRate)}`}>{formatPercent(w.successRate)}</td>
              <td className="num">{formatDuration(w.avgDurationSec)}</td>
              <td className="num muted-cell">{timeAgo(w.lastRunAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
