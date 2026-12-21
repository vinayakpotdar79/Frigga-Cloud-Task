import { shortSha, timeAgo } from '../utils/format.js';

export default function FlakyTable({ flaky }) {
  if (!flaky.length) {
    return <p className="empty">No flaky workflows detected. Every failed commit stayed failed.</p>;
  }
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Workflow</th>
            <th className="num">Flaky commits</th>
            <th className="num">Share of commits</th>
            <th>Example commits</th>
            <th className="num">Last seen</th>
          </tr>
        </thead>
        <tbody>
          {flaky.map((f) => (
            <tr key={f.workflow}>
              <td className="strong">{f.workflow}</td>
              <td className="num">
                {f.flakyCommits} of {f.totalCommits}
              </td>
              <td className="num rate-flaky">{f.flakyRate}%</td>
              <td>
                {f.exampleCommits.map((sha) => (
                  <code key={sha} className="sha">
                    {shortSha(sha)}
                  </code>
                ))}
              </td>
              <td className="num muted-cell">{timeAgo(f.lastSeenAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
