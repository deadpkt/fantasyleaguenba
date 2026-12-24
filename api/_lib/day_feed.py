# -*- coding: utf-8 -*-
"""ერთი დღის შედეგები: ვინ რამდენი ქულა დაწერა, ნებისმიერ გასულ დღეს (და დღეს).
მოთამაშეები იმ გუნდში ჩანან, სადაც იმ დღეს იყვნენ (ტრეიდის მერეც)."""
from concurrent.futures import ThreadPoolExecutor

import nba_games
import pickem_core
import projections as PJ
import live_feed as LF

BENCH = {"BE", "IR"}


def _player(p, sp):
    line = LF._line(p)
    opp = getattr(p, "pro_opponent", None)
    has_game = opp not in (None, "None")
    if not has_game:
        status = "none"
    elif getattr(p, "game_played", 0) == 100:
        status = "final"
    elif line and line.get("MIN"):
        status = "live"
    else:
        status = "upcoming"
    played = bool(line and line.get("MIN"))
    return {
        "pid": p.playerId, "name": p.name,
        "slot": getattr(p, "slot_position", None) or "BE",
        "pro": getattr(p, "proTeam", None), "opp": opp if has_game else None,
        "status": status, "played": played,
        "tip": LF._tip(p, sp) if has_game else None,
        "points": round(float(getattr(p, "points", 0) or 0), 1) if played else 0,
        "line": line if played else None,
        "injury": LF._injury(p),
    }


def _team(t, lineup, sp):
    players = sorted((_player(p, sp) for p in lineup), key=lambda x: -x["points"])
    starters = [x for x in players if x["slot"] not in BENCH]
    return {
        "tid": getattr(t, "team_id", None),
        "name": " ".join(getattr(t, "team_name", "").split()),
        "total": round(sum(x["points"] for x in starters), 1),
        "players": players,
    }


def build(league, sp):
    today = max(1, int(getattr(league, "scoringPeriodId", 0) or 1))
    if not 1 <= sp <= today:
        return None
    week = PJ._week_of(sp)
    boxes = league.box_scores(matchup_period=week, scoring_period=sp, matchup_total=False)
    matchups = []
    for b in boxes:
        if not getattr(b.home_team, "team_name", None) or not getattr(b.away_team, "team_name", None):
            continue
        matchups.append({"home": _team(b.home_team, b.home_lineup or [], sp), "away": _team(b.away_team, b.away_lineup or [], sp)})
    lo, hi = pickem_core.bounds(week)
    days = LF._days(league, lo, hi, today)
    return {
        "sp": sp, "today": today, "week": week, "done": sp < today,
        # გადასართავად: კვირის დღეები თარიღებით (მომავალი არა)
        "days": [d for d in days if d["sp"] <= today],
        # NBA-ის იმ დღის თამაშები საბოლოო ანგარიშით
        "nba": nba_games.today(next((d["date"] for d in days if d["sp"] == sp), None)),
        "matchups": matchups,
    }


def week(league, w):
    """კვირის ჯამი მოთამაშეებით: რა დაწერა სასტარტოში, რა დარჩა სკამზე, საუკეთესო დღე (podcast-ის გვერდი)."""
    today = max(1, int(getattr(league, "scoringPeriodId", 0) or 1))
    lo, hi = pickem_core.bounds(w)
    sps = [sp for sp in range(lo, hi + 1) if sp <= today]
    if w < 1 or not sps:
        return None
    with ThreadPoolExecutor(max_workers=4) as ex:
        boxes = list(ex.map(lambda sp: league.box_scores(matchup_period=w, scoring_period=sp, matchup_total=False), sps))
    dates = {d["sp"]: d["date"] for d in LF._days(league, lo, hi, today)}
    teams = {}
    for sp, day in zip(sps, boxes):
        for b in day:
            for t, lineup in ((b.home_team, b.home_lineup), (b.away_team, b.away_lineup)):
                if not getattr(t, "team_name", None):
                    continue
                team = teams.setdefault(t.team_id, {"tid": t.team_id, "name": " ".join(t.team_name.split()), "total": 0.0, "bench": 0.0, "players": {}})
                for p in lineup or []:
                    x = _player(p, sp)
                    if not x["played"]:
                        continue
                    r = team["players"].setdefault(x["pid"], {
                        "pid": x["pid"], "name": x["name"], "pro": x["pro"], "started": 0.0, "bench": 0.0, "games": 0,
                        "line": dict.fromkeys(LF.LINE, 0), "best": None})
                    k = "bench" if x["slot"] in BENCH else "started"
                    r[k] = round(r[k] + x["points"], 1)
                    team["bench" if k == "bench" else "total"] += x["points"]
                    if k == "started":
                        r["games"] += 1
                        for s in LF.LINE:
                            r["line"][s] += x["line"][s]
                        if r["best"] is None or x["points"] > r["best"]["points"]:
                            r["best"] = {"points": x["points"], "date": dates.get(sp), "opp": x["opp"], "line": x["line"]}
    out = [{**t, "total": round(t["total"], 1), "bench": round(t["bench"], 1),
            "players": sorted(t["players"].values(), key=lambda r: -r["started"])} for t in teams.values()]
    return {"week": w, "done": hi < today, "from": dates.get(lo), "to": dates.get(hi), "teams": out}
