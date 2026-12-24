# -*- coding: utf-8 -*-
"""ტრავმები: ESPN-ის ბოლო ცნობა, დაბრუნების სავარაუდო თარიღი და აქედან შანსი, რომ მოთამაშე კონკრეტულ დღეს ითამაშებს.

წესები (სტატუსი მარტო არ კმარა: OUT ხვალაც შეიძლება დაბრუნდეს):
  * OUT, დაბრუნების თარიღამდე 0; იმ დღიდან შანსი თანდათან იზრდება, რადგან ESPN-ის თარიღი სავარაუდოა;
  * DTD (GTD) თარიღიდან 60%-ით იწყება; ცნობა "ითამაშებს" ან "საეჭვოა" ამ რიცხვს ცვლის;
  * IR სლოტში მყოფი ამ კვირაში ქულას გუნდს ვერ უწერს, სანამ მენეჯერი არ გადმოიყვანს.
"""
import datetime
import json
import re
import time
import urllib.request

URL = "https://site.api.espn.com/apis/site/v2/sports/basketball/nba/injuries"
UA = {"User-Agent": "Mozilla/5.0"}
CACHE_SECONDS = 600
_mem = {"at": 0.0, "v": {}}

# თანმიმდევრობა მნიშვნელოვანია: "not expected to play" "expected to play"-საც შეიცავს
NO = re.compile(r"not expected to play|unlikely to play|won't play|will not play|not play|doubtful|ruled out|is out\b", re.I)
MAYBE = re.compile(r"questionable|game-time (decision|call)", re.I)
YES = re.compile(r"probable|expected to play|will play|good to go|cleared to play|is available|plans to play|intends to play", re.I)


def _pid(ath):
    for l in ath.get("links", []):
        m = re.search(r"/id/(\d+)", l.get("href") or "")
        if m:
            return int(m.group(1))
    return None


def feed():
    """{pid: ცნობა}. თუ ESPN არ პასუხობს, ბოლო ნანახი რჩება."""
    if _mem["v"] and time.time() - _mem["at"] < CACHE_SECONDS:
        return _mem["v"]
    try:
        with urllib.request.urlopen(urllib.request.Request(URL, headers=UA), timeout=8) as r:
            data = json.load(r)
    except Exception:
        return _mem["v"]
    out = {}
    for team in data.get("injuries", []):
        for i in team.get("injuries", []):
            pid = _pid(i.get("athlete") or {})
            if pid is None:
                continue
            d = i.get("details") or {}
            out[pid] = {
                "status": (i.get("status") or "").upper().replace("-", "_").replace(" ", "_"),
                "season": (d.get("fantasyStatus") or {}).get("abbreviation") == "OFS",
                "ret": d.get("returnDate"), "part": d.get("type"), "note": i.get("shortComment"), "date": i.get("date"),
            }
    _mem.update(at=time.time(), v=out)
    return out


def status_of(p, item):
    """ფანტაზის სტატუსი, და თუ ის ჯერ არ განახლებულა, NBA-ის ტრავმების სია."""
    s = getattr(p, "injuryStatus", None)
    if isinstance(s, str) and s not in ("", "ACTIVE", "NORMAL"):
        return s
    return item["status"] if item and item["status"] in ("OUT", "DAY_TO_DAY") else None


def _date(iso):
    try:
        return datetime.date.fromisoformat((iso or "")[:10])
    except ValueError:
        return None


def _step(days, table):
    return next(v for n, v in table if days <= n)


def chance(status, item, day, today):
    """შანსი (0–1), რომ day თარიღში ითამაშებს. None: საკმარისი ინფორმაცია არ არის."""
    if not status:
        return 1.0
    s = status.upper()
    dtd = "DAY" in s or s in ("DTD", "GTD", "QUESTIONABLE", "DOUBTFUL")
    if not dtd and "OUT" not in s and "RESERVE" not in s:
        return None
    if item and item["season"]:
        return 0.0
    if not dtd and day <= today:
        return 0.0  # OUT დღეს = არ თამაშობს
    ret = _date(item["ret"]) if item else None
    if ret is None:
        return None
    ahead = (day - max(ret, today)).days
    said = _date(item["date"])
    # ცნობა მხოლოდ უახლოეს თამაშს ეხება
    text = (item["note"] or "") if said and (day - said).days <= 2 else ""
    if dtd:
        if NO.search(text):
            return 0.15 if ahead <= 0 else 0.5
        if MAYBE.search(text):
            return 0.5
        if YES.search(text):
            return 0.9
        return 0.0 if ahead < 0 else _step(ahead, ((0, 0.6), (2, 0.75), (9999, 0.9)))
    if ahead < 0:
        return 0.0
    if YES.search(text) and not NO.search(text):
        return 0.8
    return _step(ahead, ((1, 0.4), (4, 0.6), (9, 0.85), (9999, 0.95)))
