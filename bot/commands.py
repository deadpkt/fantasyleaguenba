# -*- coding: utf-8 -*-
"""ბრძანებები: /live, /ცხრილი, /გუნდი, /მოთამაშე, /ტრავმები.
თითო ფუნქცია აბრუნებს (embed, png ან None); Discord-ის მოთხოვნებს იღებს api/discord.py."""
import concurrent.futures
import datetime as dt
import functools
import threading
import time

import bot
import cards

FRESH = 60  # წამი: ამდენ ხანს იგივე მონაცემი ხელმეორედ არ იკითხება
PARTS = {
    "achilles": "აქილევსი", "ankle": "კოჭი", "back": "ზურგი", "lower back": "წელი", "knee": "მუხლი",
    "hamstring": "ბარძაყის უკანა კუნთი", "quadriceps": "ბარძაყის კუნთი", "quad": "ბარძაყის კუნთი", "groin": "საზარდული",
    "hip": "თეძო", "calf": "წვივი", "foot": "ტერფი", "toe": "ფეხის თითი", "hand": "ხელის მტევანი", "wrist": "მაჯა",
    "finger": "თითი", "thumb": "ცერი", "shoulder": "მხარი", "elbow": "იდაყვი", "arm": "ხელი", "leg": "ფეხი",
    "shin": "წვივი", "thigh": "ბარძაყი", "heel": "ქუსლი", "rib": "ნეკნი", "ribs": "ნეკნი", "chest": "გულმკერდი",
    "neck": "კისერი", "head": "თავი", "concussion": "ტვინის შერყევა", "nose": "ცხვირი", "eye": "თვალი", "face": "სახე",
    "abdomen": "მუცლის კუნთი", "abdominal": "მუცლის კუნთი", "oblique": "მუცლის ირიბი კუნთი", "illness": "ავადმყოფობა",
    "personal": "პირადი მიზეზი", "rest": "დასვენება", "suspension": "დისკვალიფიკაცია",
}
SHORT = {"DAY_TO_DAY": "DTD", "INJURY_RESERVE": "IR", "QUESTIONABLE": "Q", "SUSPENSION": "SUSP"}
SLOTS = ["PG", "SG", "SF", "PF", "C", "G", "F", "UT", "BE", "IR"]


class NotFound(Exception):
    """ტექსტი პირდაპირ მომხმარებელს ეჩვენება."""


# ---------- მონაცემები ----------

_league, _lock = {"at": 0.0, "v": None}, threading.Lock()


def league():
    with _lock:
        if _league["v"] is None or time.monotonic() - _league["at"] > FRESH:
            _league["v"], _league["at"] = bot.League(), time.monotonic()
        return _league["v"]


@functools.lru_cache(400)
def _head(pid):
    raw = bot.headshot(pid)
    if raw is None:
        raise LookupError(pid)  # წარუმატებელი ცდა არ უნდა დამახსოვრდეს
    return raw


def head(pid):
    try:
        return _head(pid)
    except LookupError:
        return None


def heads(pids):
    pids = list(pids)
    with concurrent.futures.ThreadPoolExecutor(8) as ex:
        return dict(zip(pids, ex.map(head, pids)))


def injury_badge(p):
    s = (p.get("injury") or "").upper()
    return SHORT.get(s, s) or None


def injury_text(p):
    o = p.get("outlook") or {}
    part = PARTS.get((o.get("part") or "").lower(), o.get("part") or "")
    back = "სეზონი დაასრულა" if o.get("season") else f"ბრუნდება ~{bot.day(o['ret'])}" if o.get("ret") else ""
    return ", ".join(x for x in (part, back) if x) or "დეტალები უცნობია"


def manager(lg, name):
    q = cards.plain(name).lower()
    teams = lg.data["managers"]
    hit = [m for m in teams if cards.plain(m["team"]).lower() == q] or [m for m in teams if q and q in cards.plain(m["team"]).lower()]
    if not hit:
        raise NotFound(f"ასეთი გუნდი ვერ ვიპოვე: {name}")
    return hit[0]


def find_player(lg, text):
    """ავტომატური შემოთავაზება pid-ს აგზავნის, ხელით ჩაწერილი კი სახელს."""
    if text.isdigit():
        return int(text)
    hit = search(lg, text)
    if not hit:
        raise NotFound(f"ასეთი მოთამაშე ვერ ვიპოვე: {text}")
    return hit[0]["pid"]


def search(lg, text):
    q = text.lower().strip()
    hit = [p for p in lg.info.values() if q in p["name"].lower()]
    return sorted(hit, key=lambda p: (not any(w.startswith(q) for w in p["name"].lower().split()), -p["avg"]))


# ---------- პასუხები ----------

def live():
    lg = league()
    games = lg.live.get("matchups") or []
    if not games:
        raise NotFound("ახლა მატჩები არ არის.")
    nm, rows, lines = bot.norm, [], []
    for m in games:
        a, h = m["away"], m["home"]
        rows.append((nm(a["name"]), a["score"], nm(h["name"]), h["score"]))
        if a.get("win") is not None:
            lines.append(f"**{nm(a['name'])}** {a['win'] * 100:.0f}% : {h['win'] * 100:.0f}% **{nm(h['name'])}**\n"
                         f"პროგნოზი {bot.fmt(a['projected'])} : {bot.fmt(h['projected'])}")
    playing = sum(g["state"] == "in" for g in lg.live.get("nba") or [])
    now = f"ახლა მიდის {playing} NBA თამაში." if playing else "ახლა NBA-ის თამაში არ მიდის."
    return ({"title": f"🔴 Live: კვირა {lg.live['period']}", "url": f"{bot.SITE}/live", "color": 0xB3202C,
             "description": "მოგების შანსი. " + now + "\n\n" + "\n".join(lines), "timestamp": lg.live["updated"],
             "footer": {"text": "შანსები ჩვენი შეფასებაა"}},
            cards.results(lg.live["period"], rows, lg.logos, lg.fans, "ახლა"))


def table():
    lg = league()
    if not lg.table:
        raise NotFound("ცხრილი ჯერ არ არის.")
    rows = [{**t, "name": bot.norm(t["name"])} for t in sorted(lg.table, key=lambda t: t["seed"])]
    return ({"title": "📊 ცხრილი", "url": f"{bot.SITE}/standings", "color": cards.color_int(lg.fans.get(rows[0]["name"]))},
            cards.standings(rows, lg.done, lg.data["settings"].get("playoff_teams") or 4, lg.logos))


def team(name):
    lg = league()
    m = manager(lg, name)
    nm = bot.norm(m["team"])
    row = next((t for t in lg.table if t["tid"] == m["tid"]), None)
    order = {s: i for i, s in enumerate(SLOTS)}
    players = sorted(m["roster"], key=lambda p: (order.get(p["slot"], 7), -p["avg"]))
    sub = f"{row['w']}-{row['l']}, მე-{row['seed']} ადგილი, {bot.fmt(row['pf'])} ქულა" if row and row["seed"] > 1 else \
        f"{row['w']}-{row['l']}, პირველი ადგილი, {bot.fmt(row['pf'])} ქულა" if row else ""
    text = []
    for g in lg.live.get("matchups") or []:
        for me, opp in ((g["home"], g["away"]), (g["away"], g["home"])):
            if me["tid"] == m["tid"]:
                odds = f" · მოგების შანსი {me['win'] * 100:.0f}%" if me.get("win") is not None else ""
                text.append(f"ამ კვირაში: **{bot.fmt(me['score'])}** : {bot.fmt(opp['score'])} vs {bot.norm(opp['name'])}{odds}")
    hurt = [p for p in players if p.get("injury")]
    embed = {"title": nm, "url": f"{bot.SITE}/live", "color": cards.color_int(lg.fans.get(nm)), "description": "\n".join(text)}
    if hurt:
        embed["fields"] = [{"name": "ტრავმები", "value": "\n".join(f"**{p['name']}** {injury_badge(p)}: {injury_text(p)}" for p in hurt)[:1024]}]
    pics = heads(p["pid"] for p in players)
    return embed, cards.roster(nm, [{**p, "badge": injury_badge(p)} for p in players], sub, lg.fans.get(nm), lg.logos.get(nm), pics)


def player(text):
    lg = league()
    pid = find_player(lg, text)
    p = bot.site(f"player?pid={pid}")
    if p.get("error") or not p.get("season"):
        raise NotFound("ამ მოთამაშეზე ამ სეზონის სტატისტიკა არ არის.")
    owner = bot.norm((p.get("owner") or {}).get("team") or "")
    us = lambda iso: bot.day((dt.datetime.fromisoformat(iso) - dt.timedelta(hours=5)).isoformat())  # ამერიკული დღე, როგორც საიტზე
    fields = []
    if p.get("games"):
        fields.append({"name": "ბოლო თამაშები", "inline": True, "value": "\n".join(
            f"**{bot.fmt(g['fpts'])}** {us(g['date'])}, {'vs' if g.get('home') else '@'} {g['opp']}" for g in p["games"][:5])})
        best = max(p["games"], key=lambda g: g["fpts"])
        fields.append({"name": "სეზონის რეკორდი", "inline": True, "value": f"**{bot.fmt(best['fpts'])}** {us(best['date'])}, {best['opp']}"})
    if p.get("upcoming"):
        fields.append({"name": "შემდეგი თამაში", "inline": True, "value": f"{us(p['upcoming'][0]['date'])}, {p['upcoming'][0]['opp']}"})
    mine = lg.info.get(pid) or {}
    if mine.get("injury"):
        fields.append({"name": f"ტრავმა: {injury_badge(mine)}", "value": injury_text(mine)})
    return ({"title": p["name"], "url": f"{bot.SITE}/", "fields": fields, "color": cards.color_int(cards.code(p["pro"]))},
            cards.player(p, head(pid), lg.logos.get(owner) if owner else None))


def injuries(name=None, lg=None):
    lg = lg or league()
    teams = [manager(lg, name)] if name else lg.data["managers"]
    fields = []
    for m in teams:
        hurt = [p for p in m["roster"] if p.get("injury")]
        if hurt:
            lines = [f"`{injury_badge(p)}` **{p['name']}**{' (IR)' if p['slot'] == 'IR' else ''}: {injury_text(p)}" for p in hurt]
            fields.append({"name": f"{bot.norm(m['team'])} ({len(hurt)})", "value": "\n".join(lines)[:1024]})
    return ({"title": "🤕 ტრავმები" + (f": {bot.norm(teams[0]['team'])}" if name else ""), "url": f"{bot.SITE}/", "color": 0xB3202C,
             "description": "" if fields else "ყველა ჯანმრთელია.", "fields": fields,
             "footer": {"text": "დაბრუნების თარიღი ESPN-ის ვარაუდია"}}, None)


# ---------- Discord ----------

def _option(name, description, required=True):
    return {"type": 3, "name": name, "description": description, "required": required, "autocomplete": True, "max_length": 60}


COMMANDS = [
    {"name": "live", "description": "ამ კვირის მატჩები: ანგარიში და მოგების შანსი"},
    {"name": "ცხრილი", "description": "ლიგის ცხრილი"},
    {"name": "გუნდი", "description": "გუნდის შემადგენლობა და ამ კვირის მატჩი", "options": [_option("სახელი", "რომელი გუნდი")]},
    {"name": "მოთამაშე", "description": "მოთამაშის სტატისტიკა და ბოლო თამაშები",
     "options": [_option("სახელი", "სახელი ინგლისურად, მაგალითად Jokic")]},
    {"name": "ტრავმები", "description": "ვინ არის OUT ან DTD და როდის ბრუნდება",
     "options": [_option("გუნდი", "მხოლოდ ერთი გუნდი (არ არის აუცილებელი)", False)]},
]
BUILD = {"live": live, "ცხრილი": table, "გუნდი": team, "მოთამაშე": player, "ტრავმები": injuries}


def suggest(data):
    """სია, რომელიც წერისას ჩნდება. Discord 3 წამს აძლევს: თუ მონაცემი ვერ მოესწრო, ცარიელი სია ჯობია შეცდომას."""
    text = next((str(o.get("value") or "") for o in data.get("options") or [] if o.get("focused")), "")
    ex = concurrent.futures.ThreadPoolExecutor(1)
    try:
        lg = ex.submit(league).result(timeout=1.8)
    except Exception:
        return []
    finally:
        ex.shutdown(wait=False)
    if data["name"] == "მოთამაშე":
        found = [(f"{p['name']} ({p['pro']}, {p['avg']:.0f})", str(p["pid"])) for p in search(lg, text)]
    else:
        found = [(bot.norm(m["team"]), cards.plain(m["team"])) for m in lg.data["managers"] if text.lower() in m["team"].lower()]
    return [{"name": n[:100], "value": v[:100]} for n, v in found[:25]]


def answer(body):
    """ითვლის პასუხს და უგზავნის Discord-ს „thinking…“-ის ადგილას."""
    data, files = body["data"], None
    try:
        embed, png = BUILD[data["name"]](*[str(o["value"])[:60] for o in data.get("options") or []])
        payload = {"embeds": [embed]}
        if png:
            embed["image"] = {"url": "attachment://card.png"}
            payload["attachments"] = [{"id": 0, "filename": "card.png"}]
            files = [("card.png", png)]
    except NotFound as e:
        payload = {"content": str(e)[:300]}
    except Exception as e:
        print(f"შეცდომა ბრძანებაში ({data.get('name')}): {type(e).__name__}: {e}")
        payload = {"content": "მონაცემები ახლა ვერ მივიღე, ცოტა ხანში სცადე."}
    payload["allowed_mentions"] = {"parse": []}
    path = f"/webhooks/{body['application_id']}/{body['token']}/messages/@original"
    for i in range(5):
        try:
            return bot.request("PATCH", path, payload, files)
        except bot.DiscordError as e:
            if e.code != 404 or i == 4:  # 404: „thinking…“ Discord-ს ჯერ არ დაუწერია
                raise
            time.sleep(1)
