import { Component, type ReactNode } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

/** თუ ერთი გვერდი გატყდა, მთელი საიტი შავად აღარ რჩება: ჩანს შეტყობინება და მენიუ მუშაობს. */
export default class ErrorBoundary extends Component<{ children: ReactNode; resetKey?: string; quiet?: boolean }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidUpdate(prev: { resetKey?: string }) {
    // სხვა გვერდზე გადასვლისას თავიდან ვცდით
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null });
  }

  render() {
    if (!this.state.error) return this.props.children;
    // დეკორაცია (მაგ. თოვლი): თუ ბრაუზერი ვერ ხატავს, უბრალოდ არ ჩანს
    if (this.props.quiet) return null;
    return (
      <div className="route-error mx-auto my-12 max-w-lg rounded-3xl border border-border bg-card p-7 text-center sm:p-10">
        <div className="mx-auto mb-5 grid h-12 w-12 place-items-center rounded-2xl border border-border bg-muted text-muted-foreground"><RefreshCw className="h-5 w-5" /></div>
        <h2 className="text-xl font-semibold tracking-tight">ეს გვერდი ვერ ჩაიტვირთა</h2>
        <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-muted-foreground">მონაცემები შესაძლოა ახლდება. შეგიძლია გვერდი თავიდან ჩატვირთო.</p>
        <details className="mt-4 text-left text-xs text-muted-foreground"><summary className="cursor-pointer select-none">ტექნიკური დეტალები</summary><p className="mt-2 break-words rounded-xl bg-background p-3">{this.state.error.message}</p></details>
        <Button className="mt-5 rounded-full px-5" onClick={() => window.location.reload()}>
          <RefreshCw /> თავიდან ჩატვირთვა
        </Button>
      </div>
    );
  }
}
