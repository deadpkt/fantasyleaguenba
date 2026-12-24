# -*- coding: utf-8 -*-
"""ბარათების ხატვა (PNG) Discord-ის შეტყობინებებისთვის. ფერები იგივეა, რაც საიტზე: src/lib/nba.ts."""
import functools
import io
import os
import re

from PIL import Image, ImageDraw, ImageFont

FONTS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "fonts")
K = 2  # ორმაგ ზომაში ვხატავთ და ვამცირებთ, რომ კუთხეები გლუვი იყოს
BG, CARD, SOFT = (18, 19, 22), (28, 29, 33), (40, 41, 46)
WHITE, MUTED = (245, 246, 248), (160, 164, 172)

TINT = {
    "atl": "#E03A3E", "bos": "#007A33", "bkn": "#5b6068", "cha": "#00788C", "chi": "#CE1141", "cle": "#860038",
    "dal": "#00538C", "den": "#1d4f91", "det": "#C8102E", "gs": "#1D428A", "hou": "#CE1141", "ind": "#0b4a9e",
    "lac": "#C8102E", "lal": "#552583", "mem": "#5D76A9", "mia": "#98002E", "mil": "#00703c", "min": "#236192",
    "no": "#0a4a8f", "ny": "#006BB6", "okc": "#007AC1", "orl": "#0077C0", "phi": "#006BB6", "phx": "#e56020",
    "por": "#E03A3E", "sac": "#5A2D81", "sa": "#6d757d", "tor": "#CE1141", "utah": "#5b2b8c", "wsh": "#c8102e",
}
CODE = {"GSW": "gs", "NOP": "no", "NYK": "ny", "SAS": "sa", "UTA": "utah", "WAS": "wsh", "PHL": "phi", "PHO": "phx"}


def code(pro):
    return CODE.get((pro or "").upper(), (pro or "").lower())


def tint(c):
    h = TINT.get(c, "#4a4e57").lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def surface(c, share=.72):
    return tuple(round(a * share + b * (1 - share)) for a, b in zip(tint(c), BG))


def color_int(c):
    r, g, b = tint(c)
    return r << 16 | g << 8 | b


def plain(name):
    """გუნდის სახელი ემოჯის გარეშე (ფონტში ემოჯი არ არის)."""
    return " ".join(re.sub(r"[^\w\s.,'’&!?:+/()%-]", "", name or "").split())


@functools.lru_cache(None)
def _font(script, size, bold):
    return ImageFont.truetype(os.path.join(FONTS, f"{script}-{800 if bold else 500}.woff"), size * K)


def _runs(s):
    """ტექსტი ნაწილებად: ქართული ერთი ფონტით, დანარჩენი მეორით."""
    return [("georgian" if "Ⴀ" <= m[0][0] <= "ჿ" else "latin", m[0]) for m in re.finditer(r"[Ⴀ-ჿ]+|[^Ⴀ-ჿ]+", s)]


class Card:
    def __init__(self, w, h, bg=BG):
        self.w, self.h = w, h
        self.im = Image.new("RGB", (w * K, h * K), bg)
        self.d = ImageDraw.Draw(self.im)

    def box(self, x, y, w, h, fill, r=0, corners=None):
        self.d.rounded_rectangle([x * K, y * K, (x + w) * K - 1, (y + h) * K - 1], r * K, fill, corners=corners)

    def width(self, s, size, bold=False):
        return sum(_font(f, size, bold).getlength(t) for f, t in _runs(str(s))) / K

    def text(self, x, y, s, size, fill=WHITE, bold=False, align="l", maxw=None):
        """y არის სტრიქონის ფუძე (baseline). maxw-ზე გრძელი ტექსტი ჯერ პატარავდება, მერე იჭრება."""
        s = str(s)
        if maxw:
            floor = round(size * .72)
            while size > floor and self.width(s, size, bold) > maxw:
                size -= 1
            if self.width(s, size, bold) > maxw:
                while s and self.width(s + "…", size, bold) > maxw:
                    s = s[:-1]
                s = s.rstrip() + "…"
        w = self.width(s, size, bold)
        x -= w if align == "r" else w / 2 if align == "c" else 0
        for f, t in _runs(s):
            font = _font(f, size, bold)
            self.d.text((x * K, y * K), t, font=font, fill=fill, anchor="ls")
            x += font.getlength(t) / K
        return w

    def image(self, raw, x, y, w, h, r=0, bg=None, cover=False):
        """სურათი მოცემულ ჩარჩოში, ქვედა კიდეზე მიბჯენილი. raw=None: მხოლოდ ფონი."""
        if bg:
            self.box(x, y, w, h, bg, r)
        if not raw:
            return
        try:
            im = Image.open(io.BytesIO(raw)).convert("RGBA")
        except Exception:
            return
        pick = max if cover else min
        z = pick(w * K / im.width, h * K / im.height)
        im = im.resize((max(1, round(im.width * z)), max(1, round(im.height * z))), Image.LANCZOS)
        layer = Image.new("RGBA", (round(w * K), round(h * K)))
        layer.paste(im, ((layer.width - im.width) // 2, layer.height - im.height if not cover else (layer.height - im.height) // 2))
        mask = Image.new("L", layer.size)
        ImageDraw.Draw(mask).rounded_rectangle([0, 0, layer.width - 1, layer.height - 1], r * K, 255)
        self.im.paste(layer, (round(x * K), round(y * K)), Image.composite(layer.getchannel("A"), Image.new("L", layer.size), mask))

    def logo(self, raw, x, y, size, name, bg=SOFT):
        """გუნდის ლოგო; თუ არ იხსნება (მაგ. SVG), სახელის პირველი ასო."""
        try:
            Image.open(io.BytesIO(raw or b"")).verify()
        except Exception:
            self.box(x, y, size, size, bg, size * .2)
            self.text(x + size / 2, y + size * .68, plain(name)[:1].upper(), round(size * .5), bold=True, align="c")
            return
        self.image(raw, x, y, size, size, round(size * .2), bg)

    def png(self):
        out = io.BytesIO()
        self.im.resize((self.w, self.h), Image.LANCZOS).save(out, "PNG", optimize=True)
        return out.getvalue()


def n(v):
    return f"{round(v):,}"


def hero(kicker, corner, big, label, name, owner, stats, pro, head, logo):
    """დიდი ბარათი ერთ მოთამაშეზე. stats: [(მნიშვნელობა, წარწერა)]"""
    k = Card(1200, 630, surface(code(pro)))
    k.image(head, -50, 70, 690, 500)
    k.text(56, 82, kicker, 34, bold=True)
    k.text(1144, 82, corner, 26, align="r")
    k.text(1144, 330, big, 250, bold=True, align="r")
    k.text(1144, 378, label, 28, align="r")
    k.text(1144, 446, name, 46, bold=True, align="r", maxw=520)
    w = k.text(1144, 492, plain(owner) if owner else "თავისუფალი", 27, align="r", maxw=440)
    if owner:
        k.logo(logo, 1144 - w - 48, 464, 36, owner, BG)
    k.box(0, 522, 1200, 108, BG)
    for i, (v, s) in enumerate(stats):
        x = 95 + i * 1010 / (len(stats) - 1)
        k.text(x, 576, v, 36, bold=True, align="c")
        k.text(x, 606, s, 18, MUTED, align="c")
    return k.png()


def monster(p, owner, when, head, logo):
    """p: მოთამაშე day API-დან."""
    ln = p.get("line") or {}
    stats = [(ln.get(s, 0), s) for s in ("PTS", "REB", "AST", "STL", "BLK", "3PM")]
    stats += [(f"{ln.get('FGM', 0)}/{ln.get('FGA', 0)}", "FG"), (f"{ln.get('FTM', 0)}/{ln.get('FTA', 0)}", "FT")]
    return hero("MONSTER GAME", when, n(p["points"]), "ფენტეზი ქულა", p["name"], owner, stats, p["pro"], head, logo)


def player(p, head, logo):
    """p: მოთამაშე player API-დან."""
    s = p["season"]
    ln = s.get("line") or {}
    stats = [(ln.get(k, 0), k) for k in ("PTS", "REB", "AST", "STL", "BLK", "3PM")]
    stats += [(f"{(ln.get(k) or 0) * 100:.0f}%", k) for k in ("FG%", "FT%")]
    owner = (p.get("owner") or {}).get("team")
    return hero(f"{p['pro']} · {p['pos']}", f"{s['gp']} თამაში", n(s["avg"]), "საშუალო ფენტეზი ქულა", p["name"], owner, stats,
                p["pro"], head, logo)


def roster(team, players, sub, fan, logo, heads):
    """players: შემადგენლობა (data API), უკვე დალაგებული; badge: ტრავმის წარწერა"""
    cols, rows = 5, -(-len(players) // 5)
    k = Card(1200, 150 + rows * 262 + 14)
    k.box(0, 0, 1200, 126, surface(fan))
    k.logo(logo, 36, 28, 70, team, BG)
    k.text(126, 62, plain(team), 38, bold=True, maxw=1000)
    k.text(126, 98, sub, 23)
    for i, p in enumerate(players):
        x, y = 28 + (i % cols) * 230.5, 150 + (i // cols) * 262
        k.box(x, y, 222, 250, CARD, 16)
        k.box(x, y, 222, 146, surface(code(p["pro"])), 16, (True, True, False, False))
        k.image(heads.get(p["pid"]), x + 12, y + 12, 198, 134)
        k.text(x + 12, y + 30, p["slot"], 18, bold=True)
        if p.get("badge"):
            w = k.width(p["badge"], 16, True) + 16
            k.box(x + 212 - w, y + 10, w, 26, (190, 40, 48), 8)
            k.text(x + 212 - w / 2, y + 29, p["badge"], 16, bold=True, align="c")
        k.text(x + 14, y + 180, p["name"], 21, bold=True, maxw=194)
        k.text(x + 14, y + 226, f"{p['avg']:.0f}", 34, bold=True)
        k.text(x + 208, y + 224, p["pro"], 18, MUTED, align="r")
    return k.png()


def standings(rows, week, playoff, logos):
    k = Card(1200, 150 + 78 * len(rows) + 30)
    k.text(48, 72, "ცხრილი", 44, bold=True)
    k.text(48, 108, f"{week} კვირის შემდეგ", 22, MUTED)
    for x, s in ((760, "მოგება"), (960, "სულ ქულა"), (1130, "სერია")):
        k.text(x, 108, s, 20, MUTED, align="r")
    for i, t in enumerate(rows):
        y = 132 + i * 78
        k.box(28, y, 1144, 70, CARD if i < playoff else (23, 24, 27), 14)
        k.text(68, y + 46, t["seed"], 28, WHITE if i < playoff else MUTED, True, "c")
        k.logo(logos.get(t["name"]), 104, y + 12, 46, t["name"])
        k.text(170, y + 46, plain(t["name"]), 29, bold=i < playoff, maxw=440)
        k.text(760, y + 46, f"{t['w']}-{t['l']}" + (f"-{t['t']}" if t.get("t") else ""), 30, bold=True, align="r")
        k.text(960, y + 46, n(t["pf"]), 27, MUTED, align="r")
        s = t.get("streak") or ""
        k.text(1130, y + 46, s, 27, (92, 200, 130) if s.startswith("W") else (235, 105, 105), True, "r")
    return k.png()


def results(week, games, logos, fans, head="შედეგები"):
    """games: [(სახელი, ქულა, სახელი, ქულა)]"""
    k = Card(1200, 126 + 138 * len(games) + 14)
    k.text(40, 78, f"კვირა {week}: {head}", 42, bold=True)
    for i, (a, sa, b, sb) in enumerate(games):
        y, h = 112 + i * 138, 124
        ca, cb = surface(fans.get(a)), surface(fans.get(b))
        if fans.get(a) == fans.get(b):
            cb = (62, 65, 72)
        k.box(28, y, 572, h, ca, 18, (True, False, False, True))
        k.box(600, y, 572, h, cb, 18, (False, True, True, False))
        dim = (205, 208, 214)
        k.logo(logos.get(a), 52, y + 32, 60, a, BG)
        k.text(130, y + 73, plain(a), 29, WHITE if sa >= sb else dim, sa >= sb, maxw=280)
        k.text(576, y + 80, n(sa), 50, WHITE if sa >= sb else dim, sa >= sb, "r")
        k.logo(logos.get(b), 1088, y + 32, 60, b, BG)
        k.text(1070, y + 73, plain(b), 29, WHITE if sb >= sa else dim, sb >= sa, "r", maxw=280)
        k.text(624, y + 80, n(sb), 50, WHITE if sb >= sa else dim, sb >= sa)
    return k.png()


def trade(sides, logos, fans, heads, info, pending):
    """sides: [(გუნდი, [მოთამაშეები, რომლებსაც იღებს])]; info: {pid: {avg, pro}}"""
    most = max(len(ps) for _, ps in sides)
    colw = 1200 / len(sides)
    k = Card(1200, 250 + 124 * most + 16)
    k.text(40, 74, "ტრეიდი განხილვაშია" if pending else "ტრეიდი შედგა", 42, bold=True)
    for i, (team, players) in enumerate(sides):
        x, w = i * colw + (28 if i == 0 else 8), colw - 36
        k.box(x, 104, w, k.h - 104 - 24, CARD, 20)
        c = surface(fans.get(team))
        if i and fans.get(team) == fans.get(sides[0][0]):
            c = (62, 65, 72)
        k.box(x, 104, w, 100, c, 20, (True, True, False, False))
        k.logo(logos.get(team), x + 22, 126, 56, team, BG)
        k.text(x + 96, 150, plain(team), 29, bold=True, maxw=w - 120)
        k.text(x + 96, 182, "იღებს", 22)
        for j, p in enumerate(players):
            y, meta = 218 + j * 124, info.get(p["pid"]) or {}
            k.image(heads.get(p["pid"]), x + 20, y + 4, 104, 104, 52, surface(code(meta.get("pro"))), cover=True)
            k.text(x + 144, y + 54, p["name"], 30, bold=True, maxw=w - 270)
            if meta:
                k.text(x + 144, y + 86, meta["pro"], 22, MUTED)
                k.text(x + w - 26, y + 58, f"{meta['avg']:.0f}", 40, bold=True, align="r")
                k.text(x + w - 26, y + 86, "საშუალო", 19, MUTED, align="r")
    return k.png()
