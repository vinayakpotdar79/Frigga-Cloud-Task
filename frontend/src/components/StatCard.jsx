// A single figure: big value with a plain label and optional note.
export default function StatCard({ label, value, hint, tone = 'neutral' }) {
  return (
    <div className={`figure figure-${tone}`}>
      <div className="figure-value">{value}</div>
      <div className="figure-label">{label}</div>
      {hint && <div className="figure-hint">{hint}</div>}
    </div>
  );
}
