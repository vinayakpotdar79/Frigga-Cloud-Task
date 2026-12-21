const LABELS = { success: 'Passed', failure: 'Failed', cancelled: 'Cancelled', other: 'Skipped' };

export default function StatusBadge({ status }) {
  return (
    <span className={`badge badge-${status}`}>
      <span className="badge-dot" aria-hidden="true" />
      {LABELS[status] || status}
    </span>
  );
}
