# -*- coding: utf-8 -*-
"""Wolt Channel Fantasy-ს Discord ბოტი.

ეშვება დროდადრო (GitHub Actions, .github/workflows/discord-bot.yml). ბრძანებებს (/live და სხვა) ცალკე პასუხობს
Vercel: api/discord.py. ბოტი კითხულობს საიტის API-ს, ადარებს იმას, რაც არხებში უკვე წერია, და ამატებს მხოლოდ ახალს. ცალკე ბაზა არ აქვს: რა დაიწერა უკვე, თვითონ Discord-ში ჩანს,
რადგან ყოველი შეტყობინების ბმულის ბოლოს წერია მისი გასაღები (მაგ. #mg-65-5041939).

გარემოს ცვლადები:
  DISCORD_BOT_TOKEN  ბოტის token (საიდუმლო)
  DISCORD_GUILD_ID   საჭიროა მხოლოდ მაშინ, თუ ბოტი რამდენიმე სერვერზეა
  SITE_URL           საიტის მისამართი
  MONSTER_POINTS     რამდენი ქულიდან იწერება Monster Game (90)
  FAIL_LOUD          1: შეცდომისას გაშვება წითლდება
  DRY_RUN            საქაღალდე: Discord-ში არაფერი იგზავნება, ყველაფერი აქ ინახება"""
import datetime as dt
import hashlib
import itertools
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid

import cards

SITE = (os.environ.get("SITE_URL") or "https://fantasyleaguenba.vercel.app").rstrip("/")
MONSTER = float(os.environ.get("MONSTER_POINTS") or 90)
API = os.environ.get("DISCORD_API") or "https://discord.com/api/v10"
UTC = dt.timezone.utc
NOW = dt.datetime.now(UTC)
MONTHS = "იან თებ მარ აპრ მაი ივნ ივლ აგვ სექ ოქტ ნოე დეკ".split()
# არხი იძებნება სახელის ნაწილით, ამიტომ წინ ემოჯი და ხაზი ხელს არ უშლის
CHANNELS = {"welcome": "welcome", "rules": "წესები", "general": "ზოგადი", "trash": "trash", "table": "ცხრილი",
            "results": "შედეგები", "trades": "ტრეიდები", "polls": "პროგნოზები"}
TRADE_DAYS = 3  # ამაზე ძველი ტრეიდი აღარ იწერება
HEALED_HOURS = 12  # ამდენ ხანს უნდა აღარ ეწეროს ტრავმა, რომ დავიჯეროთ: ESPN ხანდახან ნაწილს არ აბრუნებს
NEUTRAL = 0x4A4E57


def day(iso):
    d = dt.date.fromisoformat(iso[:10])
    return f"{d.day} {MONTHS[d.month - 1]}"


def norm(name):
    return " ".join((name or "").split())


def fmt(v):
    return cards.n(v)


# ---------- საიტი ----------

def fetch(url, tries=3):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=60) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code == 404 or i == tries - 1:
                raise
        except OSError:
            if i == tries - 1:
                raise
        time.sleep(3 * (i + 1))


def site(path):
    return json.loads(fetch(f"{SITE}/api/{path}"))


def picture(url):
    try:
        return fetch(url, 2)
    except Exception:
        return None


class Logos(dict):
    """გუნდის ლოგო, მხოლოდ მაშინ, როცა ბარათს სჭირდება."""
    def __init__(self, urls):
        super().__init__()
        self.urls = urls

    def get(self, name, default=None):
        if name not in self:
            u = self.urls.get(name)
            self[name] = picture(f"{SITE}/api/logo?u={urllib.parse.quote(u, safe='')}") if u else None
        return self[name]


def headshot(pid):
    return picture(f"https://a.espncdn.com/i/headshots/nba/players/full/{pid}.png")


# ---------- Discord ----------

class DiscordError(Exception):
    code = 0


def request(method, path, payload=None, files=None, token=None):
    """Discord-ის API. token არ სჭირდება მხოლოდ ბრძანების პასუხს (იქ გასაღები მისამართშია)."""
    headers = {"User-Agent": "DiscordBot (https://discord.com, 1.0)"}
    if token:
        headers["Authorization"] = f"Bot {token}"
    body = None
    if payload is not None:
        js = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        if files:
            b = uuid.uuid4().hex
            parts = [('name="payload_json"', "application/json", js)]
            parts += [(f'name="files[{i}]"; filename="{name}"', "image/png", raw) for i, (name, raw) in enumerate(files)]
            body = b"".join(f"--{b}\r\nContent-Disposition: form-data; {h}\r\nContent-Type: {t}\r\n\r\n".encode() + raw + b"\r\n"
                            for h, t, raw in parts) + f"--{b}--\r\n".encode()
            headers["Content-Type"] = f"multipart/form-data; boundary={b}"
        else:
            body, headers["Content-Type"] = js, "application/json"
    for attempt in range(5):
        try:
            req = urllib.request.Request(API + path, data=body, headers=headers, method=method)
            with urllib.request.urlopen(req, timeout=30) as r:
                raw = r.read()
                return json.loads(raw) if raw else None
        except urllib.error.HTTPError as e:
            text = e.read().decode("utf-8", "replace")
            if e.code == 429 and attempt < 4:
                try:
                    wait = float(json.loads(text).get("retry_after", 2))
                except ValueError:
                    wait = 5
                time.sleep(min(wait, 60) + .3)
                continue
            # 5xx-ზე POST-ს არ ვიმეორებთ: შეიძლება უკვე დაიწერა და გაორმაგდეს
            if e.code >= 500 and method != "POST" and attempt < 4:
                time.sleep(2)
                continue
            err = DiscordError(f"{method} {'/webhooks/…' if path.startswith('/webhooks/') else path.split('?')[0]}: {e.code} {text[:300]}")
            err.code = e.code
            raise err from None


class Discord:
    def __init__(self, token):
        self.token = token
        self.me = self.call("GET", "/users/@me")["id"]
        self.guild = self._guild()
        found = [c for c in self.call("GET", f"/guilds/{self.guild}/channels") if c["type"] in (0, 5)]
        self.channels = {k: next((c["id"] for c in found if part in c["name"].lower()), None) for k, part in CHANNELS.items()}
        self._seen = {}

    def _guild(self):
        want = os.environ.get("DISCORD_GUILD_ID")
        ids = [g["id"] for g in self.call("GET", "/users/@me/guilds")]
        if want and want in ids:
            return want
        if want or not ids:
            raise DiscordError("ბოტი სერვერზე ჯერ არ არის დამატებული (ან DISCORD_GUILD_ID არასწორია)")
        if len(ids) > 1:
            raise DiscordError("ბოტი რამდენიმე სერვერზეა: მიუთითე DISCORD_GUILD_ID")
        return ids[0]

    def call(self, method, path, payload=None, files=None):
        return request(method, path, payload, files, self.token)

    def mine(self, ch, days):
        """ბოტის დაწერილი შეტყობინებები ბოლო `days` დღის განმავლობაში."""
        hit = self._seen.get(ch)
        if hit and hit[0] >= days:
            return hit[1]
        limit, before, out = NOW - dt.timedelta(days=days), "", []
        for _ in range(100):
            page = self.call("GET", f"/channels/{ch}/messages?limit=100{before}")
            out += [m for m in page if m["author"]["id"] == self.me]
            if len(page) < 100 or dt.datetime.fromisoformat(page[-1]["timestamp"]) < limit:
                break
            before = f"&before={page[-1]['id']}"
        self._seen[ch] = (days, out)
        return out

    def send(self, ch, payload, files=None):
        m = self.call("POST", f"/channels/{ch}/messages", payload, files)
        if ch in self._seen:
            self._seen[ch][1].insert(0, {**m, **{k: payload[k] for k in ("embeds", "poll") if k in payload}})
        return m

    def edit(self, ch, mid, payload, files=None):
        self.call("PATCH", f"/channels/{ch}/messages/{mid}", payload, files)
        for m in self._seen.get(ch, (0, []))[1]:
            if m["id"] == mid:
                m["embeds"] = payload["embeds"]


class Dry:
    """გასინჯვა: შეტყობინებები საქაღალდეში იწერება. ქცევა იგივეა, რაც Discord-ის."""
    def __init__(self, folder):
        self.folder = folder
        os.makedirs(folder, exist_ok=True)
        self.path = os.path.join(folder, "messages.json")
        self.log = json.load(open(self.path, encoding="utf-8")) if os.path.exists(self.path) else []
        self.guild, self.channels = "0", {k: k for k in CHANNELS}

    def mine(self, ch, days):
        return [m for m in self.log if m["channel"] == ch]

    def _save(self, m, files):
        for name, raw in files or []:
            open(os.path.join(self.folder, f"{m['id']}-{name}"), "wb").write(raw)
        json.dump(self.log, open(self.path, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        return m

    def send(self, ch, payload, files=None):
        m = {"id": str(len(self.log) + 1), "channel": ch, "edits": 0, **payload}
        self.log.append(m)
        return self._save(m, files)

    def edit(self, ch, mid, payload, files=None):
        m = next(m for m in self.log if m["id"] == mid)
        m.update(payload)
        m["edits"] += 1
        return self._save(m, files)


# ---------- ერთი შეტყობინება ----------

def upsert(dc, where, key, state, build, days, link=""):
    """წერს შეტყობინებას, თუ ამ გასაღებით ჯერ არ არსებობს; თუ არსებობს და state შეიცვალა, ასწორებს.
    build() -> (embed, png ან None), იძახება მხოლოდ საჭიროებისას."""
    ch = dc.channels.get(where)
    if not ch:
        return None
    tag = hashlib.sha1(json.dumps(state, ensure_ascii=False, sort_keys=True).encode()).hexdigest()[:8]
    old = None
    for m in dc.mine(ch, days):
        url = ((m.get("embeds") or [{}])[0]).get("url") or ""
        if "#" in url and url.rsplit("#", 1)[1].rsplit("~", 1)[0] == key:
            if url.endswith("~" + tag):
                return "same"
            old = m
            break
    embed, png = build()
    embed["url"] = f"{SITE}{link or '/'}#{key}~{tag}"
    embed.setdefault("color", NEUTRAL)
    files = None
    payload = {"embeds": [embed], "allowed_mentions": {"parse": []}}
    if png:
        name = f"{key}.png"
        embed["image"] = {"url": f"attachment://{name}"}
        files = [(name, png)]
        payload["attachments"] = [{"id": 0, "filename": name}]
    if old:
        dc.edit(ch, old["id"], payload, files)
        print(f"  {where}: განახლდა {key}")
        return "edited"
    dc.send(ch, payload, files)
    print(f"  {where}: დაიწერა {key}")
    return "sent"


def poll(dc, question, answers, hours, days):
    ch = dc.channels.get("polls")
    if not ch or any(((m.get("poll") or {}).get("question") or {}).get("text") == question for m in dc.mine(ch, days)):
        return
    dc.send(ch, {"poll": {"question": {"text": question}, "answers": [{"poll_media": {"text": a[:55]}} for a in answers],
                          "duration": max(1, min(768, int(hours))), "allow_multiselect": False}})
    print(f"  polls: დაიწერა {question}")


# ---------- არხები ----------

class League:
    def __init__(self):
        self.data = site("data")
        self.live = site("live")
        self.logos = Logos({norm(k): v for k, v in self.data["logos"].items()})
        self.fans = {norm(k): v for k, v in self.data["fans"].items()}
        self.table = self.data["current"].get("table") or []
        self.info = {p["pid"]: p for p in self.data.get("waivers") or []}
        self.info.update({p["pid"]: p for m in self.data["managers"] for p in m["roster"]})
        self.games = [{**g, "h": norm(g["h"]), "a": norm(g["a"])} for g in self.data["current"].get("schedule") or []]
        weeks = {g["p"] for g in self.games}
        self.done = max((w for w in weeks if all(g["done"] for g in self.games if g["p"] == w)), default=0)
        self._week = None

    @property
    def week(self):
        """ბოლო დასრულებული კვირა მოთამაშეების ქულებით."""
        if self._week is None:
            self._week = site(f"day?week={self.done}")
        return self._week

    def week_games(self, w):
        return [g for g in self.games if g["p"] == w]


def monsters(dc, lg):
    """90+ ფენტეზი ქულა. თამაშის დროსვე იწერება და ბოლომდე თვითონ ახლდება."""
    today = lg.live["today"]
    for sp in (today - 1, today):
        if sp < 1:
            continue
        try:
            d = site(f"day?sp={sp}")
        except urllib.error.HTTPError as e:
            if e.code == 404:
                continue
            raise
        date = next((x["date"] for x in d["days"] if x["sp"] == sp), None) or NOW.date().isoformat()
        hits = [(p, norm(m[s]["name"])) for m in d["matchups"] for s in ("away", "home") for p in m[s]["players"]
                if p.get("played") and p["points"] >= MONSTER]
        for p, owner in sorted(hits, key=lambda x: x[0]["points"]):
            final = p.get("status") == "final"

            def build(p=p, owner=owner, final=final):
                opp = f" vs {p['opp']}" if p.get("opp") else ""
                bench = " სკამზე იჯდა, ქულა არ ჩაითვალა 💀" if p.get("slot") in ("BE", "IR") else ""
                text = f"**{owner}** · {p['pro']}{opp}{'' if final else ' · თამაში გრძელდება'}{bench}"
                return ({"title": f"👹 MONSTER GAME: {p['name']}, {fmt(p['points'])} ქულა", "description": text,
                         "color": cards.color_int(cards.code(p["pro"]))},
                        cards.monster(p, owner, day(date), headshot(p["pid"]), lg.logos.get(owner)))

            upsert(dc, "general", f"mg-{sp}-{p['pid']}", [p["points"], final, p.get("line")], build, 4, f"/live?day={sp}")


def trades(dc, lg):
    limit = NOW - dt.timedelta(days=TRADE_DAYS)
    fresh = [t for t in lg.data["trades"]["current"] if dt.datetime.fromisoformat(t["date"]) > limit]
    for t in reversed(fresh):
        gets = {}
        for s in t["sides"]:
            gets.setdefault(norm(s["to"]), []).extend(s["gives"])
        # ვინც მხოლოდ გასცა, ისიც ჩანდეს
        for s in t["sides"]:
            gets.setdefault(norm(s["team"]), [])
        sides, pending = list(gets.items()), bool(t.get("pending"))
        ident = sorted((team, sorted(p["pid"] for p in ps)) for team, ps in sides)
        key = "tr-" + hashlib.sha1(json.dumps(ident, ensure_ascii=False).encode()).hexdigest()[:10]

        def build(sides=sides, pending=pending, t=t):
            lines = [f"**{team}** იღებს: {', '.join(p['name'] for p in ps) or 'არაფერს'}" for team, ps in sides]
            heads = {p["pid"]: headshot(p["pid"]) for _, ps in sides for p in ps}
            title = "⏳ ტრეიდი განხილვაშია" if pending else "🔄 ტრეიდი შედგა"
            return ({"title": title, "description": "\n".join(lines), "timestamp": t["date"],
                     "color": cards.color_int(lg.fans.get(sides[0][0]))},
                    cards.trade(sides, lg.logos, lg.fans, heads, lg.info, pending))

        upsert(dc, "trades", key, pending, build, TRADE_DAYS + 4, "/trades")


def injuries(dc, lg):
    """ვინ გახდა OUT ან DTD: იწერება მხოლოდ სტატუსის შეცვლა, ESPN-ის ყოველდღიური ცნობა კი არა.
    ვის რა სტატუსი ჰქონდა, ბოლო შეტყობინების ბმულში წერია: #inj~3134908O.4433255D.
    პატარა ასოს მოსდევს საათი, როცა ტრავმა სიიდან გაქრა."""
    import commands
    ch = dc.channels.get("trades")
    if not ch:
        return
    now = {p["pid"]: (p, norm(m["team"])) for m in lg.data["managers"] for p in m["roster"] if p.get("injury")}
    hour = int(NOW.timestamp() // 3600)
    letter = lambda p: p["injury"][0].upper()
    pack = lambda st: "inj~" + ".".join(f"{pid}{v}" for pid, v in sorted(st.items()))
    last = next((m for m in dc.mine(ch, 60) if "#inj~" in (((m.get("embeds") or [{}])[0]).get("url") or "")), None)

    def post(embeds, state):
        embeds[0]["url"] = f"{SITE}/#{pack(state)}"
        dc.send(ch, {"embeds": embeds, "allowed_mentions": {"parse": []}})

    if last is None:
        # პირველად: ერთი საერთო სია, თორემ ყველა ძველი ტრავმა ცალ-ცალკე დაიწერებოდა
        embed, _ = commands.injuries(lg=lg)
        embed["description"] = "ახლა ასეა. აქედან დაიწერება, როცა ვინმე OUT ან DTD გახდება." if now else "ახლა ყველა ჯანმრთელია."
        post([embed], {pid: letter(p) for pid, (p, _) in now.items()})
        print("  trades: დაიწერა ტრავმების სია")
        return

    before = {}
    for x in last["embeds"][0]["url"].split("#inj~", 1)[1].split("."):
        pid = "".join(itertools.takewhile(str.isdigit, x))
        if pid:
            before[int(pid)] = x[len(pid):]
    state = {}
    for pid, v in before.items():
        gone = hour if v[0].isupper() else int(v[1:])
        if pid not in now and hour - gone < HEALED_HOURS:
            state[pid] = f"{v[0].lower()}{gone}"
    # ტრავმირებული, რომელიც ვიღაცამ ახლა აიყვანა, ახალი ამბავი არ არის
    joined = {p["pid"] for a in lg.data.get("activity") or [] if dt.datetime.fromisoformat(a["date"]) > NOW - dt.timedelta(days=2)
              for p in a.get("added") or []}
    fresh = []
    for pid, (p, team) in now.items():
        old = before.get(pid, "")[:1].upper()
        if old != letter(p) and not (not old and pid in joined):
            fresh.append((p, team, old))
        else:
            state[pid] = letter(p)

    fresh.sort(key=lambda x: (letter(x[0]) != "O", -(x[0].get("avg") or 0)))
    was = {"O": "OUT", "D": "DTD", "I": "IR", "Q": "Q", "S": "SUSP"}
    for i in range(0, len(fresh), 10):  # Discord ერთ შეტყობინებაში 10 ბარათს იღებს
        embeds = []
        for p, team, old in fresh[i:i + 10]:
            state[p["pid"]] = letter(p)
            badge, dtd = commands.injury_badge(p), letter(p) in "DQ"
            note = f"\nადრე: {was.get(old, old)}" if old else ""
            embeds.append({"title": f"{'🟡' if dtd else '🔴'} {p['name']}: {badge}", "color": 0xE0A526 if dtd else 0xB3202C,
                           "description": f"**{team}** · {p['pro']}\n{commands.injury_text(p)}{note}",
                           "thumbnail": {"url": f"https://a.espncdn.com/i/headshots/nba/players/full/{p['pid']}.png"}})
        # დანარჩენი ჯერ ძველი სტატუსით რჩება: თუ შემდეგი ვერ გაიგზავნა, მომავალ გაშვებაზე დაიწერება
        rest = {p["pid"]: before[p["pid"]] for p, _, old in fresh[i + 10:] if old}
        post(embeds, {**state, **rest})
        print(f"  trades: დაიწერა ტრავმა ({len(embeds)})")
    if not fresh and state != before:
        keep = ("title", "description", "color", "fields", "footer")
        embeds = [{**{k: e[k] for k in keep if k in e}, **({"thumbnail": {"url": e["thumbnail"]["url"]}} if e.get("thumbnail") else {})}
                  for e in last["embeds"]]
        embeds[0]["url"] = f"{SITE}/#{pack(state)}"
        dc.edit(ch, last["id"], {"embeds": embeds})


def table(dc, lg):
    """ერთი შეტყობინება, რომელიც ყოველი კვირის მერე ახლდება."""
    if not lg.table or not lg.done:
        return
    rows = [{**t, "name": norm(t["name"])} for t in sorted(lg.table, key=lambda t: t["seed"])]
    spots = lg.data["settings"].get("playoff_teams") or 4
    state = [[t["name"], t["w"], t["l"], t["pf"], t["seed"]] for t in rows]
    upsert(dc, "table", "table", state, lambda: (
        {"title": "📊 ცხრილი", "description": f"პლეიოფში პირველი {spots} გუნდი გადის. სურათი თავისით ახლდება.",
         "color": cards.color_int(lg.fans.get(rows[0]["name"])), "timestamp": NOW.isoformat()},
        cards.standings(rows, lg.done, spots, lg.logos)), 400, "/standings")


def results(dc, lg):
    w = lg.done
    if not w:
        return
    games = lg.week_games(w)
    since = (NOW.date() - dt.date.fromisoformat(lg.week["to"])).days + 2
    owned = [(p, norm(t["name"])) for t in lg.week["teams"] for p in t["players"]]
    total = [(t, s) for g in games for t, s in ((g["h"], g["hs"]), (g["a"], g["as"]))]

    def final():
        best, close = max(total, key=lambda x: x[1]), min(games, key=lambda g: abs(g["hs"] - g["as"]))
        stars = sorted(owned, key=lambda x: -x[0]["started"])[:3]
        game, who = max(((p, o) for p, o in owned if p.get("best")), key=lambda x: x[0]["best"]["points"])
        return ({"title": f"🏆 კვირა {w} დასრულდა", "color": cards.color_int(lg.fans.get(best[0])),
                 "description": f"კვირის საუკეთესო გუნდი: **{best[0]}**, {fmt(best[1])} ქულა",
                 "fields": [
                     {"name": "კვირის გმირები", "value": "\n".join(f"{i}. **{p['name']}** {fmt(p['started'])} ({o})"
                                                                  for i, (p, o) in enumerate(stars, 1))},
                     {"name": "საუკეთესო თამაში", "value": f"**{game['name']}** {fmt(game['best']['points'])} ({who})", "inline": True},
                     {"name": "ყველაზე ახლო მატჩი", "inline": True,
                      "value": f"{close['h']} vs {close['a']}, სხვაობა {fmt(abs(close['hs'] - close['as']))}"}]},
                cards.results(w, [(g["h"], g["hs"], g["a"], g["as"]) for g in games], lg.logos, lg.fans))

    upsert(dc, "results", f"wk-{w}", [[g["h"], g["hs"], g["a"], g["as"]] for g in games], final, since, "/recap")

    def roast():
        worst, blow = min(total, key=lambda x: x[1]), max(games, key=lambda g: abs(g["hs"] - g["as"]))
        win, lose = (blow["h"], blow["a"]) if blow["hs"] > blow["as"] else (blow["a"], blow["h"])
        bench = max(owned, key=lambda x: x[0]["bench"])
        bt = max(lg.week["teams"], key=lambda t: t["bench"])
        fields = [{"name": "🪦 კვირის ყველაზე ცუდი გუნდი", "value": f"**{worst[0]}**, სულ {fmt(worst[1])} ქულა"},
                  {"name": "🔨 ყველაზე დიდი განადგურება",
                   "value": f"**{win}** vs **{lose}**, სხვაობა {fmt(abs(blow['hs'] - blow['as']))}"}]
        if bench[0]["bench"] > 0:
            fields += [{"name": "🪑 სკამზე დამარხული", "value": f"**{bench[0]['name']}**: {fmt(bench[0]['bench'])} ქულა {bench[1]}-ის სკამზე"},
                       {"name": "🤡 ვინ დატოვა ყველაზე მეტი ქულა სკამზე", "value": f"**{norm(bt['name'])}**, {fmt(bt['bench'])} ქულა"}]
        return {"title": f"😈 კვირა {w}: სირცხვილის დაფა", "description": "ახლა თქვენი დროა, ბიჭებო.", "fields": fields,
                "color": 0xB3202C}, None

    upsert(dc, "trash", f"tt-{w}", w, roast, since, "/podcast")

    top = sorted(owned, key=lambda x: -x[0]["started"])[:5]
    if since <= 5:  # კვირის დასრულებიდან 3 დღემდე
        poll(dc, f"კვირა {w}: ვინ იყო MVP?", [f"{p['name']}, {fmt(p['started'])}" for p, _ in top], 48, since)


def predictions(dc, lg):
    """კვირის გამოკითხვები: იხსნება კვირის ბოლო დღეს და იხურება ახალი კვირის პირველ დღეს, თამაშებამდე."""
    days = lg.live.get("days") or []
    if not days:
        return
    first, last = (dt.date.fromisoformat(days[i]["date"]) for i in (0, -1))
    for week, start in ((lg.live["period"], first), (lg.live["period"] + 1, last + dt.timedelta(days=1))):
        close = dt.datetime.combine(start, dt.time(17), UTC)
        left = (close - NOW).total_seconds() / 3600
        games = lg.week_games(week)
        if not 2 <= left <= 33 or not games:
            continue
        proj = {norm(k): v["weeks"].get(str(week)) for k, v in (lg.data.get("projections") or {}).get("teams", {}).items()}

        def intro(games=games, week=week, proj=proj):
            lines = []
            for g in games:
                a, b = proj.get(g["h"]), proj.get(g["a"])
                odds = f"\nპროგნოზი {fmt(a[0])} : {fmt(b[0])}" if a and b else ""
                lines.append(f"**{g['h']}** vs **{g['a']}**{odds}")
            return {"title": f"🔮 კვირა {week}: ვინ მოიგებს?", "color": 0x6D4AA8,
                    "description": "\n\n".join(lines) + f"\n\nხმის მიცემა იხურება <t:{int(close.timestamp())}:R>."}, None

        upsert(dc, "polls", f"pr-{week}", week, intro, 4, "/")
        for g in games:
            poll(dc, f"კვირა {week}: {g['h']} vs {g['a']}", [g["h"], g["a"]], left, 4)


def welcome(dc, lg):
    about = [("rules", "ქულები, შემადგენლობა და პლეიოფი"), ("general", f"Monster Game: ყველა, ვინც {fmt(MONSTER)}+ ფენტეზი ქულა დააგროვა"),
             ("trash", "ყოველი კვირის სირცხვილის დაფა"), ("table", "ცხრილი, რომელიც თავისით ახლდება"),
             ("results", "კვირის ანგარიშები და გმირები"), ("trades", "ტრეიდები და ტრავმები: ვინ გახდა OUT ან DTD"),
             ("polls", "ხმა მიეცი, ვინ მოიგებს და ვინ იყო MVP")]
    lines = [f"<#{dc.channels[k]}> {text}" for k, text in about if dc.channels.get(k)]
    links = [("მთავარი", "/"), ("Live", "/live"), ("ცხრილი", "/standings"), ("სტატისტიკა", "/stats"), ("Podcast", "/podcast")]
    text = (f"ჩვენი ფენტეზი ლიგა: {len(lg.table)} გუნდი, სეზონი {lg.data['current']['label']}.\n\n" + "\n".join(lines)
            + "\n\n**საიტი:** " + " · ".join(f"[{t}]({SITE}{u})" for t, u in links))
    upsert(dc, "welcome", "welcome", text, lambda: ({"title": "🏀 Wolt Channel Fantasy", "description": text, "color": 0xF26B21,
                                                    "thumbnail": {"url": f"{SITE}/icon-192.png"}}, None), 4000)


def rules(dc, lg):
    s = lg.data.get("settings") or {}
    if not s.get("scoring"):
        return
    num = lambda v: f"{v:+g}"
    score = "\n".join(f"`{num(x['points']):>4}` {x['label']}" for x in s["scoring"])
    slots = " · ".join(f"{x['slot']}×{x['count']}" if x["count"] > 1 else x["slot"] for x in s["roster"])
    fields = [{"name": "ქულები", "value": score[:1024]}, {"name": "შემადგენლობა", "value": slots[:1024]},
              {"name": "სეზონი", "value": f"{s['regular_season_weeks']} კვირა, მერე პლეიოფი: {s['playoff_teams']} გუნდი, "
                                          f"რაუნდი {s['playoff_round_weeks']} კვირა"},
              {"name": "ტრეიდი და waiver", "value": f"ვეტოს სჭირდება {s['veto_votes']} ხმა. Waiver {s['waiver_hours']} საათი."}]
    upsert(dc, "rules", "rules", fields, lambda: ({"title": "📜 ლიგის წესები", "fields": fields, "color": 0xC9A24B,
                                                  "description": "პირდაპირ ESPN-ის პარამეტრებიდან, ცვლილება აქაც აისახება."}, None), 4000)


STEPS = (welcome, rules, monsters, trades, injuries, table, results, predictions)


def run(dc, lg, steps=STEPS):
    """აბრუნებს შეცდომების რაოდენობას. ერთი არხის შეცდომა სხვებს არ აჩერებს."""
    global NOW
    NOW, bad = dt.datetime.now(UTC), 0
    for step in steps:
        try:
            step(dc, lg)
        except Exception as e:
            bad += 1
            print(f"::warning::შეცდომა ({step.__name__}): {type(e).__name__}: {e}")
    return bad


def report_channels(dc):
    missing = [CHANNELS[k] for k, v in dc.channels.items() if not v]
    if missing:
        print("ეს არხები ვერ ვიპოვე (სახელში ეს სიტყვა უნდა ეწეროს):", ", ".join(missing))


def setup_commands(dc):
    """რთავს ბრძანებებს: არეგისტრირებს სერვერზე და Discord-ს ეუბნება, რომ პასუხი Vercel-ზე ეძებოს. ცვლის მხოლოდ საჭიროებისას."""
    import commands
    app = dc.call("GET", "/applications/@me")
    path = f"/applications/{app['id']}/guilds/{dc.guild}/commands"
    shape = lambda c: (c["name"], c["description"], [(o["type"], o["name"], o["description"], bool(o.get("required")),
                                                     bool(o.get("autocomplete"))) for o in c.get("options") or []])
    if sorted(map(shape, dc.call("GET", path))) != sorted(map(shape, commands.COMMANDS)):
        dc.call("PUT", path, commands.COMMANDS)
        print("  ბრძანებები დარეგისტრირდა")
    url = f"{SITE}/api/discord"
    if app.get("interactions_endpoint_url") != url:
        try:
            dc.call("PATCH", "/applications/@me", {"interactions_endpoint_url": url})
            print("  ბრძანებები ჩაირთო")
        except DiscordError as e:
            raise DiscordError(f"ბრძანებები ვერ ჩაირთო. Vercel-ში DISCORD_PUBLIC_KEY სწორად წერია და საიტი თავიდან გაეშვა? ({e})") from None


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    dry, token = os.environ.get("DRY_RUN"), (os.environ.get("DISCORD_BOT_TOKEN") or "").strip()
    if not dry and not token:
        print("DISCORD_BOT_TOKEN ჯერ არ არის დამატებული: ბოტი გამორთულია. ინსტრუქცია: bot/README.md")
        return 0
    # შეცდომა წითლად მხოლოდ მოთხოვნით ჩანს (Run workflow-ში მონიშვნა); სხვა დროს გაფრთხილებაა, რომ GitHub-მა
    # ყოველ 10 წუთში წერილი არ გამოგზავნოს, თუ ESPN ან საიტი ცოტა ხნით გაითიშა
    loud = 1 if os.environ.get("FAIL_LOUD") == "1" else 0
    try:
        dc = Dry(dry) if dry else Discord(token)
        report_channels(dc)
        lg = League()
    except (DiscordError, OSError, ValueError) as e:
        print(f"::warning::ბოტი ვერ გაეშვა: {e}")
        return loud
    bad = run(dc, lg)
    if not dry:
        try:
            setup_commands(dc)
        except (DiscordError, OSError) as e:
            bad += 1
            print(f"::warning::{e}")
    print("მზადაა" if not bad else f"შეცდომა {bad} ნაწილში")
    return loud if bad else 0


if __name__ == "__main__":
    sys.exit(main())
