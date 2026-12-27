/** A station clock. Its first hour is the hour that matters. */
const point = (minute: number, r: number) => {
  const a = (minute / 60) * 2 * Math.PI - Math.PI / 2;
  return [100 + r * Math.cos(a), 100 + r * Math.sin(a)] as const;
};
const wedge = (from: number, to: number, r: number, inner: number) => {
  const [x1, y1] = point(from, r), [x2, y2] = point(to, r), [x3, y3] = point(to, inner), [x4, y4] = point(from, inner);
  const big = to - from > 30 ? 1 : 0;
  return `M${x1} ${y1}A${r} ${r} 0 ${big} 1 ${x2} ${y2}L${x3} ${y3}A${inner} ${inner} 0 ${big} 0 ${x4} ${y4}Z`;
};

export const TASKS = [
  { from: 0, to: 10, label: "1930", tone: "red", at: [128, 58] },
  { from: 10, to: 25, label: "Bank", tone: "ink", at: [148, 118] },
  { from: 25, to: 40, label: "Proof", tone: "blue", at: [92, 158] },
  { from: 40, to: 60, label: "Complaint", tone: "ink", at: [64, 82] },
] as const;

export function Dial({ minutes, tasks = false, label }: { minutes: number | null; tasks?: boolean; label: string }) {
  const m = minutes === null ? 10 : Math.min(minutes, 59.9);
  const [hx, hy] = point(minutes === null ? 10 : minutes % 60, 58);
  return (
    <svg className="dial" viewBox="0 0 200 200" width="200" height="200" role="img" aria-label={label}>
      <circle cx="100" cy="100" r="97" className="d-case" />
      <circle cx="100" cy="100" r="90" className="d-face" />
      {tasks
        ? TASKS.map((t) => {
            const [x, y] = t.at;
            return (
              <g key={t.label}>
                <path d={wedge(t.from + 0.35, t.to - 0.35, 88, 78)} className={`d-${t.tone}`} />
                <text x={x} y={y} textAnchor="middle" className="d-label">{t.label}</text>
              </g>
            );
          })
        : m >= 59.9 ? <circle cx="100" cy="100" r="88" className="d-spent" /> : m > 0.5 && <path d={wedge(0, m, 88, 0.01)} className="d-spent" />}
      {Array.from({ length: 60 }, (_, i) => {
        const [x1, y1] = point(i, tasks ? 75 : 86), [x2, y2] = point(i, tasks ? (i % 5 ? 72 : 67) : i % 5 ? 81 : 72);
        return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} className={i % 5 ? "d-tick" : "d-hour"} />;
      })}
      <g className={tasks ? "d-hand sweep" : "d-hand"}>
        <line x1="100" y1="100" x2={hx} y2={hy} />
        <circle cx={hx} cy={hy} r={tasks ? 0 : 6} />
      </g>
      <circle cx="100" cy="100" r="5" className="d-pin" />
    </svg>
  );
}
