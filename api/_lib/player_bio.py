# -*- coding: utf-8 -*-
"""მოთამაშის დოსიე ESPN-ის საჯარო API-დან: ბიოგრაფია, ჯილდოები, კარიერა სეზონებად,
NBA-ში ადგილები და თამაშების შედეგები (სახლში/გასვლაზე, მოგება/წაგება, ანგარიში).
თითო ნაწილი დამოუკიდებელია: თუ ერთი ვერ ჩაიტვირთა, დანარჩენი მაინც ჩანს."""
import datetime
import json
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor

BASE = "https://site.web.api.espn.com/apis/common/v3/sports/basketball/nba/athletes/"
TTL = 1800
_mem = {}


def _get(pid, path):
    try:
        req = urllib.request.Request(f"{BASE}{pid}{path}", headers={"accept": "application/json", "user-agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=7) as r:
            return json.load(r)
    except Exception:
        return {}


def _bio(d):
    a = d.get("athlete") or {}
    if not a:
        return None
    return {
        "age": a.get("age"), "height": a.get("displayHeight"), "weight": a.get("displayWeight"),
        "born": a.get("displayDOB"), "birthplace": a.get("displayBirthPlace"),
        "college": (a.get("college") or {}).get("name"), "experience": a.get("displayExperience"),
        "draft": a.get("displayDraft"), "position": (a.get("position") or {}).get("displayName"),
    }


def _ranks(d):
    stats = (((d.get("athlete") or {}).get("statsSummary")) or {}).get("statistics") or []
    return [{"key": s.get("abbreviation") or s.get("name"), "value": s.get("displayValue"), "rank": s.get("rank")}
            for s in stats if s.get("rank")]


def _awards(d):
    out = []
    for a in d.get("awards") or []:
        years = []
        for y in a.get("seasons") or []:
            y = str(y)
            years.append(f"{int(y) - 1}-{y[2:]}" if y.isdigit() else y)
        out.append({"name": a.get("name"), "count": len(years) or 1, "seasons": years})
    return out


def _career(d):
    teams = d.get("teams") or {}
    out = {}
    for c in d.get("categories") or []:
        name = c.get("name")
        if name not in ("averages", "totals", "miscellaneous"):
            continue
        out[name] = {
            "labels": c.get("labels") or [],
            "rows": [{"season": (s.get("season") or {}).get("displayName"),
                      "team": (teams.get(s.get("teamSlug")) or {}).get("abbreviation") or "",
                      "stats": s.get("stats") or []} for s in reversed(c.get("statistics") or [])],
            "total": c.get("totals") or [],
        }
    return out or None


def _results(d):
    """[(თამაშის დრო, {სახლში?, შედეგი, ანგარიში})]"""
    out = []
    for e in (d.get("events") or {}).values():
        try:
            when = datetime.datetime.fromisoformat(str(e.get("gameDate")).replace("Z", "+00:00"))
        except ValueError:
            continue
        out.append((when, {"home": e.get("atVs") != "@", "won": e.get("gameResult") == "W" if e.get("gameResult") in ("W", "L") else None,
                    "score": e.get("score") or None}))
    return out


def result_at(results, iso):
    """დაწყების დრო ორ წყაროში ზოგჯერ ცოტათი განსხვავდება, ამიტომ უახლოეს თამაშს ვიღებთ (8 საათამდე)."""
    none = {"home": None, "won": None, "score": None}
    if not iso or not results:
        return none
    t = datetime.datetime.fromisoformat(iso)
    when, res = min(results, key=lambda r: abs((r[0] - t).total_seconds()))
    return res if abs((when - t).total_seconds()) < 8 * 3600 else none


def build(pid):
    hit = _mem.get(pid)
    if hit and time.time() - hit[0] < TTL:
        return hit[1]
    with ThreadPoolExecutor(4) as ex:
        main, bio, stats, log = ex.map(lambda p: _get(pid, p), ("", "/bio", "/stats", "/gamelog"))
    out = {"bio": _bio(main), "ranks": _ranks(main), "awards": _awards(bio), "career": _career(stats), "results": _results(log)}
    # ნაწილობრივ პასუხს არ ვიმახსოვრებთ, რომ შემდეგმა მოთხოვნამ თავიდან სცადოს
    if main and bio and stats and log:
        _mem[pid] = (time.time(), out)
    return out
