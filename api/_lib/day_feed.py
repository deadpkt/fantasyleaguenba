# -*- coding: utf-8 -*-
"""ერთი დღის შედეგები: ვინ რამდენი ქულა დაწერა, ნებისმიერ გასულ დღეს (და დღეს).
მოთამაშეები იმ გუნდში ჩანან, სადაც იმ დღეს იყვნენ (ტრეიდის მერეც)."""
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
    return {
        "sp": sp, "today": today, "week": week, "done": sp < today,
        # გადასართავად: კვირის დღეები თარიღებით (მომავალი არა)
        "days": [d for d in LF._days(league, lo, hi, today) if d["sp"] <= today],
        "matchups": matchups,
    }
