import type { ReactNode } from "react";

/** გვერდის სათაური: ერთი კომპაქტური ზოლი, მარჯვნივ მოქმედებები.
 *  "სტატისტიკა · 2026-27" → სათაური "სტატისტიკა" და გვერდით "2026-27". */
export default function PageHeader({ title, description, children }: { title: string; description?: string; children?: ReactNode }) {
  const [main, badge] = title.split(" · ");
  return (
    <header className="section-header hero-in">
      <div className="min-w-0">
        <h1 className="page-title">
          <span className="min-w-0 relative break-words">{main}</span>
          {badge && <span className="page-title-badge tabular">{badge}</span>}
        </h1>
        {description && <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-muted-foreground">{description}</p>}
      </div>
      {children && <div className="shrink-0">{children}</div>}
    </header>
  );
}
