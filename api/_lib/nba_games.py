# -*- coding: utf-8 -*-
"""NBA-ის ერთი დღის თამაშები ESPN-ის საჯარო scoreboard-იდან: ანგარიში, მეოთხედი, დრო.
გუნდის კოდი ისეთივეა, როგორიც მოთამაშეს აქვს ფანტაზიში (GSW, NOP...), რომ ერთმანეთს დაუკავშირდეს."""
import json
import urllib.request

URL = "https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard"
UA = {"User-Agent": "Mozilla/5.0"}
# ESPN scoreboard → espn-api-ს კოდები
CODE = {"GS": "GSW", "NO": "NOP", "NY": "NYK", "SA": "SAS", "UTAH": "UTA", "WSH": "WAS", "PHI": "PHL", "PHX": "PHO"}
ORDER = {"in": 0, "pre": 1, "post": 2}


def _detail(status):
    state = status["type"]["state"]
    if state != "in":
        return None
    if status["type"].get("name") == "STATUS_HALFTIME":
        return "ნახევარი"
    period = status.get("period") or 0
    name = f"Q{period}" if period <= 4 else f"OT{period - 4}"
    return f"{name} {status.get('displayClock') or ''}".strip()


def _side(comp):
    abbr = comp["team"]["abbreviation"]
    return {"code": CODE.get(abbr, abbr), "abbr": abbr, "score": int(comp.get("score") or 0)}


def today(date=None):
    """date: 'YYYY-MM-DD' (ამერიკული დღე). შეცდომისას ცარიელი სია: Live ამის გამო არ უნდა ჩავარდეს."""
    url = f"{URL}?dates={date.replace('-', '')}" if date else URL
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=5) as r:
            data = json.load(r)
    except Exception:
        return []
    out = []
    for e in data.get("events", []):
        try:
            c = e["competitions"][0]
            sides = {x["homeAway"]: _side(x) for x in c["competitors"]}
            status = c["status"]
            out.append({
                "id": e.get("id"),
                "state": status["type"]["state"],
                "clock": _detail(status),
                "tip": e.get("date"),
                "home": sides["home"],
                "away": sides["away"],
            })
        except (KeyError, IndexError, TypeError):
            continue
    out.sort(key=lambda g: (ORDER.get(g["state"], 3), g["tip"] or ""))
    return out
