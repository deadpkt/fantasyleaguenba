import { lazy, Suspense, useEffect, type ComponentType } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useLeague } from "@/lib/useLeague";
import { LeagueProvider } from "@/lib/league";
import { Skeleton } from "@/components/ui/skeleton";
import SiteHeader, { sectionOf } from "@/components/layout/SiteHeader";
import Scoreboard, { pairsFromLeague } from "@/components/league/Scoreboard";
import { useData } from "@/lib/league";
import Footer from "@/components/layout/Footer";
import Snow from "@/components/layout/Snow";
import SiteFx, { PageTransition } from "@/components/layout/SiteFx";
import Home from "@/pages/Home";

/** გვერდები ცალკე ფაილებად იტვირთება, როცა საჭიროა (პირველი გახსნა უფრო სწრაფია).
 *  ახალი deploy-ის შემდეგ ძველი ფაილი შეიძლება აღარ არსებობდეს: მაშინ გვერდს ერთხელ ვანახლებთ. */
function page(load: () => Promise<{ default: ComponentType }>) {
  return lazy(() =>
    load().catch((e) => {
      const k = "wcf-chunk-reload";
      let tried = false;
      try {
        tried = sessionStorage.getItem(k) === "1";
        sessionStorage.setItem(k, "1");
      } catch {
        /* private mode */
      }
      if (!tried) window.location.reload();
      throw e;
    }),
  );
}

const Managers = page(() => import("@/pages/Managers"));
const Standings = page(() => import("@/pages/Standings"));
const History = page(() => import("@/pages/History"));
const Records = page(() => import("@/pages/Records"));
const Seasons = page(() => import("@/pages/Seasons"));
const HeadToHead = page(() => import("@/pages/HeadToHead"));
const Live = page(() => import("@/pages/Live"));
const Trades = page(() => import("@/pages/Trades"));
const TeamProfile = page(() => import("@/pages/TeamProfile"));
const Player = page(() => import("@/pages/Player"));
const Recap = page(() => import("@/pages/Recap"));
const Podcast = page(() => import("@/pages/Podcast"));
const RecapArchive = page(() => import("@/pages/RecapArchive"));
const Trophies = page(() => import("@/pages/Trophies"));
const Analytics = page(() => import("@/pages/Analytics"));
const DraftGrades = page(() => import("@/pages/DraftGrades"));
const Stats = page(() => import("@/pages/Stats"));
import SubNav from "@/components/layout/SubNav";
import { InstallBanner } from "@/components/layout/InstallApp";
import BottomNav from "@/components/layout/BottomNav";
import ErrorBoundary from "@/components/layout/ErrorBoundary";
import { isHolidaySeason } from "@/lib/holiday";

/** შეცდომის ჩარჩო, რომელიც გვერდის შეცვლისას თავიდან ცდის */
function RouteErrorBoundary({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation();
  return <ErrorBoundary resetKey={pathname}>{children}</ErrorBoundary>;
}

/** გვერდის შეცვლისას თავში ავდივართ */
function ScrollTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function PageSkeleton() {
  return (
    <div className="page-skeleton space-y-7 pt-8 md:pt-12" aria-label="გვერდი იტვირთება" role="status">
      <div className="space-y-3"><Skeleton className="h-3 w-24" /><Skeleton className="h-10 w-64 max-w-full" /><Skeleton className="h-4 w-96 max-w-full" /></div>
      <div className="grid gap-4 sm:grid-cols-3"><Skeleton className="h-28" /><Skeleton className="h-28" /><Skeleton className="h-28" /></div>
      <Skeleton className="h-56" />
      <div className="space-y-2 rounded-2xl bg-card p-4">{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-10" />)}</div>
    </div>
  );
}

function Loading({ error }: { error?: string }) {
  return (
    <div className="container relative z-10 space-y-6 py-10">
      {error ? (
        <div className="load-error rounded-2xl border border-destructive/25 bg-card p-5 text-sm shadow-sm">
          <div className="font-medium">მონაცემები ვერ ჩაიტვირთა ESPN-იდან.</div>
          <div className="mt-1 text-muted-foreground">{error}</div>
        </div>
      ) : (
        <>
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-4 w-96 max-w-full" />
          <div className="grid gap-4 md:grid-cols-3">
            <Skeleton className="h-36" />
            <Skeleton className="h-36" />
            <Skeleton className="h-36" />
          </div>
          <Skeleton className="h-56" />
        </>
      )}
    </div>
  );
}

/** კვირის ტაბლო სეზონის გვერდებზე (მთავარს და Live-ს თავისი აქვს; ტელეფონზე ადგილს არ ვხარჯავთ) */
function WeekBar() {
  const data = useData();
  const label = sectionOf(useLocation().pathname)?.label;
  if (!data.current.drafted || label !== "სეზონი") return null;
  return <div className="hidden pt-5 lg:block"><Scoreboard pairs={pairsFromLeague(data)} /></div>;
}

export default function App() {
  const state = useLeague();

  return (
    <BrowserRouter>
      <div className={isHolidaySeason() ? "site-shell holiday-season" : "site-shell"}>
      <ScrollTop />
      <SiteFx />
      {state.status !== "ready" ? (
        <>
          <SiteHeader league="wolt channel" season="" />
          <Loading error={state.status === "error" ? state.message : undefined} />
        </>
      ) : (
        <LeagueProvider data={state.data}>
          <SiteHeader league={state.data.league} season={state.data.current.label} data={state.data} />
          <main className="container relative z-10 min-h-[60vh]">
            <WeekBar />
            <SubNav />
            <RouteErrorBoundary>
            <PageTransition>
            <Suspense fallback={<PageSkeleton />}>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/managers" element={<Managers />} />
              <Route path="/standings" element={<Standings />} />
              <Route path="/history" element={<History />} />
              <Route path="/records" element={<Records />} />
              <Route path="/seasons" element={<Seasons />} />
              <Route path="/h2h" element={<HeadToHead />} />
              <Route path="/live" element={<Live />} />
              <Route path="/trades" element={<Trades />} />
              <Route path="/announcements" element={<Navigate to="/" replace />} />
              <Route path="/team/:tid" element={<TeamProfile />} />
              <Route path="/player/:pid" element={<Player />} />
              <Route path="/odds" element={<Navigate to="/analytics?tab=odds" replace />} />
              <Route path="/analytics" element={<Analytics />} />
              <Route path="/draft-grades" element={<DraftGrades />} />
              <Route path="/stats" element={<Stats />} />
              <Route path="/recap" element={<Recap />} />
              <Route path="/podcast" element={<Podcast />} />
              <Route path="/archive" element={<RecapArchive />} />
              <Route path="/trophies" element={<Trophies />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
            </Suspense>
            </PageTransition>
            </RouteErrorBoundary>
          </main>
          <Footer league={state.data.league} season={state.data.current.label} updatedAt={state.data.updated_at} />
          {isHolidaySeason() && <ErrorBoundary quiet><Snow /></ErrorBoundary>}
          <ErrorBoundary quiet><InstallBanner /></ErrorBoundary>
          <BottomNav />
        </LeagueProvider>
      )}
      </div>
    </BrowserRouter>
  );
}
