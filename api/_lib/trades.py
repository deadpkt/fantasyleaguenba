# -*- coding: utf-8 -*-
"""ტრეიდების ისტორია.
- მიმდინარე სეზონი: ყოველი ტრეიდი დეტალურად (ESPN-ის აქტივობიდან)
- წინა სეზონები: ESPN დეტალებს აღარ გასცემს — მხოლოდ ტრეიდების რაოდენობა გუნდების მიხედვით (არქივიდან)"""
import datetime
import json


def _name(t):
    return " ".join(getattr(t, "team_name", str(t or "")).split())


def _review_hours(league):
    """რამდენი საათი აქვს ტრეიდს განხილვისთვის (ვეტოს პერიოდი), სანამ ESPN მოთამაშეებს გადაიტანს."""
    try:
        raw = league.espn_request.league_get(params={"view": "mSettings"})
        return int(((raw.get("settings") or {}).get("tradeSettings") or {}).get("revisionHours") or 0)
    except Exception:
        return 0


def current(league):
    """დასრულებული ტრეიდები (ESPN 244) და ისინი, რომლებიც ახლა განხილვაშია (224, ვადა ჯერ არ გასულა).
    განხილვის ვადის მერე 244-ის გარეშე დარჩენილი ტრეიდი არ შედგა (ვეტო ან გაუქმება) და არ ჩანს."""
    out = _current(league)
    review = [t for t in out if t.get("pending")]
    if not review:
        return out
    hours = _review_hours(league) or 24
    now = datetime.datetime.now(datetime.timezone.utc)
    for tr in review:
        at = datetime.datetime.fromisoformat(tr["date"]) + datetime.timedelta(hours=hours)
        tr["process_at"] = at.isoformat()
        # ESPN დამუშავებას ხანდახან ცოტათი აგვიანებს
        tr["expired"] = now > at + datetime.timedelta(hours=1)
    return [{k: v for k, v in t.items() if k != "expired"} for t in out if not t.get("expired")]


def _current(league):
    """[{date, sides: [{team, gives: [{name, pid}]}]}] — უახლესი პირველი."""
    # ESPN-ის ახალი transaction feed მიღებულ trade-ს 224 ტიპით აბრუნებს,
    # ხოლო espn-api ჯერ მხოლოდ ძველ 244 (TRADED) ტიპს იცნობს. ამიტომ raw
    # communication feed-ს ვკითხულობთ და ორივე ტიპს ვამუშავებთ.
    try:
        teams = {int(t.team_id): t for t in league.teams}
        roster_players = {int(p.playerId): p for t in league.teams for p in (getattr(t, "roster", None) or [])}
        filters = {
            "topics": {
                "filterType": {"value": ["ACTIVITY_TRANSACTIONS"]},
                "limit": 100,
                "limitPerMessageSet": {"value": 100},
                "offset": 0,
                "sortMessageDate": {"sortPriority": 1, "sortAsc": False},
                "filterIncludeMessageTypeIds": {"value": [224, 244]},
            }
        }
        data = league.espn_request.league_get(
            extend="/communication/",
            params={"view": "kona_league_communication"},
            headers={"x-fantasy-filter": json.dumps(filters)},
        )
        out, seen = [], set()
        for topic in data.get("topics", []):
            messages = [m for m in topic.get("messages", []) if m.get("messageTypeId") in (224, 244)]
            if not messages:
                continue
            signature = tuple(sorted((int(m.get("from", 0)), int(m.get("to", 0)), int(m.get("targetId", 0))) for m in messages))
            done = any(m["messageTypeId"] == 244 for m in messages)
            # სია უახლესით იწყება: 224-ს თუ მერე 244 მოჰყვა, ის უკვე დათვლილია
            if done:
                seen.add(signature)
            elif signature in seen:
                seen.discard(signature)
                continue
            sides = {}
            for message in messages:
                source = int(message.get("from", 0))
                target = int(message.get("to", 0))
                pid = int(message.get("targetId", 0))
                if source not in teams or target not in teams or not pid:
                    continue
                player = league.player_map.get(pid) or league.player_map.get(str(pid)) or roster_players.get(pid)
                player_name = player if isinstance(player, str) else getattr(player, "name", f"Player {pid}")
                sides.setdefault(source, {"team": _name(teams[source]), "to": _name(teams[target]), "gives": []})["gives"].append({
                    "name": player_name, "pid": pid
                })
            if len(sides) >= 2:
                stamp = topic.get("date") or messages[0].get("date")
                out.append({"date": datetime.datetime.fromtimestamp(stamp / 1000, datetime.timezone.utc).isoformat(),
                            "sides": list(sides.values()), "pending": not done})
        if out:
            return out
    except Exception:
        # ძველი ESPN ფორმატისთვის ქვემოთ არსებული espn-api fallback რჩება.
        pass

    out = []
    try:
        acts = league.recent_activity(size=100, msg_type="TRADED")
    except Exception:
        return out
    for a in acts:
        sides = {}
        for team, action, player, *_ in a.actions:
            if action != "TRADED":
                continue
            # ESPN-ში ტრეიდის ჩანაწერი გუნდს უთითებს, საიდანაც მოთამაშე წავიდა
            side = sides.setdefault(_name(team), [])
            side.append({"name": getattr(player, "name", str(player)), "pid": getattr(player, "playerId", None)})
        if not sides:
            continue
        teams = list(sides)
        res = []
        for t in teams:
            # 2-გუნდიან ტრეიდში მიმღები = მეორე გუნდი
            to = [x for x in teams if x != t][0] if len(teams) == 2 else None
            res.append({"team": t, "to": to, "gives": sides[t]})
        out.append({"date": datetime.datetime.fromtimestamp(a.date / 1000, datetime.timezone.utc).isoformat(), "sides": res})
    return out


def past(seasons, season_label):
    """[{season, total, teams: [{team, trades}]}] — წინა სეზონების მიმოხილვა."""
    out = []
    for y in sorted(seasons, reverse=True):
        s = seasons[y]
        if not s.get("complete"):
            continue
        teams = sorted(({"team": " ".join(t["name"].split()), "trades": t.get("trades", 0)} for t in s["teams"].values()),
                       key=lambda x: -x["trades"])
        # თითო ტრეიდში 2 გუნდი მონაწილეობს
        total = sum(t["trades"] for t in teams) // 2
        out.append({"season": season_label(y), "total": total, "teams": teams})
    return out
