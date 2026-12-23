interface Props {
  data?: number[];
  width?: number;
  height?: number;
}

export default function Sparkline({ data = [], width = 68, height = 22 }: Props) {
  if (!data || data.length < 2) {
    return <span className="sparkline-empty muted">—</span>;
  }

  let min = data[0];
  let max = data[0];
  for (let i = 1; i < data.length; i++) {
    if (data[i] < min) min = data[i];
    if (data[i] > max) max = data[i];
  }
  const span = max - min || 1;
  const pad = 2;
  const usableW = width - pad * 2;
  const usableH = height - pad * 2;

  const pts = data.map((v, i) => {
    const x = pad + (i / (data.length - 1)) * usableW;
    const y = pad + (1 - (v - min) / span) * usableH;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const delta = data[data.length - 1] - data[0];
  const color = delta > 0 ? "var(--up)" : delta < 0 ? "var(--down)" : "var(--fg-dim)";
  const linePath = `M ${pts.join(" L ")}`;
  const areaPath = `${linePath} L ${(width - pad).toFixed(1)},${height - pad} L ${pad},${height - pad} Z`;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="sparkline-svg"
      aria-hidden="true"
    >
      <path d={areaPath} fill={color} fillOpacity={0.14} />
      <path d={linePath} fill="none" stroke={color} strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}
