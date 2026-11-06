import type { LucideIcon } from "lucide-react";

type Metric = { label: string; value: string | number; detail: string };

export default function SectionOverview({ icon: Icon, eyebrow, title, metrics }: { icon: LucideIcon; eyebrow: string; title: string; metrics: Metric[] }) {
  return (
    <section className="insight-overview" aria-label={eyebrow}>
      <div className="insight-intro">
        <span className="insight-eyebrow"><Icon size={14} />{eyebrow}</span>
        <h2>{title}</h2>
      </div>
      <dl className="insight-metrics">
        {metrics.map(m => <div key={m.label}><dt>{m.label}</dt><dd className="tabular">{m.value}</dd><p>{m.detail}</p></div>)}
      </dl>
    </section>
  );
}
