export function BarChart({ title, description, items }: { title: string; description: string; items: { label: string; value: number | null; max?: number }[] }) {
  const maximum = Math.max(1, ...items.map((item) => item.max ?? item.value ?? 0));
  return <section className="analytics-chart" aria-label={title} role="group"><h2>{title}</h2><p>{description}</p>{items.length ? <ul>{items.map((item) => <li key={item.label}><span>{item.label}</span><div className="analytics-bar-track" role="img" aria-label={`${item.label}: ${item.value ?? "No score"}`}><i style={{ width: `${item.value === null ? 0 : Math.max(0, Math.min(100, (item.value / maximum) * 100))}%` }} /></div><b>{item.value ?? "—"}</b></li>)}</ul> : <p className="analytics-empty">No records available for this view yet.</p>}</section>;
}

export function MetricCards({ items }: { items: { label: string; value: number | string; note?: string }[] }) {
  return <section className="dashboard-cards-grid analytics-metrics">{items.map((item) => <article className="dashboard-info-card" key={item.label}><small>{item.label}</small><strong className="analytics-value">{item.value}</strong>{item.note && <p>{item.note}</p>}</article>)}</section>;
}
