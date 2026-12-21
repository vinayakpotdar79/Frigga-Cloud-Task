import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import { formatDuration } from '../utils/format.js';

const AXIS = { fontSize: 12, fill: '#5b6b7a' };

// Bars = runs per day (passed/failed), line = average duration on the right axis.
export default function DurationChart({ points }) {
  if (!points.length) return <p className="empty">No finished runs in this period.</p>;

  return (
    <ResponsiveContainer width="100%" height={300}>
      <ComposedChart data={points} margin={{ top: 8, right: 4, left: -16, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke="#e3e8ed" />
        <XAxis dataKey="date" tickFormatter={(d) => d.slice(5)} tick={AXIS} tickLine={false} axisLine={false} minTickGap={16} />
        <YAxis yAxisId="runs" allowDecimals={false} tick={AXIS} tickLine={false} axisLine={false} />
        <YAxis
          yAxisId="dur"
          orientation="right"
          tickFormatter={(v) => formatDuration(v)}
          tick={AXIS}
          tickLine={false}
          axisLine={false}
          width={70}
        />
        <Tooltip
          cursor={{ fill: 'rgba(16,32,46,0.04)' }}
          contentStyle={{ borderRadius: 8, border: '1px solid #d6dde4', boxShadow: 'none' }}
          formatter={(value, name) => (name === 'Average duration' ? formatDuration(value) : value)}
        />
        <Legend iconType="circle" iconSize={8} />
        <Bar isAnimationActive={false} yAxisId="runs" dataKey="success" name="Passed" stackId="r" fill="#1f9d6b" radius={[0, 0, 0, 0]} />
        <Bar isAnimationActive={false} yAxisId="runs" dataKey="failure" name="Failed" stackId="r" fill="#d6453d" radius={[3, 3, 0, 0]} />
        <Line
          isAnimationActive={false}
          yAxisId="dur"
          type="monotone"
          dataKey="avgDurationSec"
          name="Average duration"
          stroke="#2b59e8"
          strokeWidth={2.5}
          dot={false}
        />
      </ComposedChart>
    </ResponsiveContainer>
  );
}
