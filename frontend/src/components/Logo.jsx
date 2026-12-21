// Mark made of the same ticks used in the run strip.
export default function Logo({ light = false }) {
  const base = light ? '#f2f6f9' : '#10202e';
  return (
    <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true">
      <rect x="2" y="10" width="3.4" height="10" rx="1.7" fill="#3ddc97" />
      <rect x="7.6" y="5" width="3.4" height="15" rx="1.7" fill="#3ddc97" />
      <rect x="13.2" y="9" width="3.4" height="11" rx="1.7" fill="#ff6b61" />
      <rect x="18.8" y="4" width="3.4" height="16" rx="1.7" fill={base} />
    </svg>
  );
}
