# -*- coding: utf-8 -*-
"""GET /api/day?sp=17 — ერთი დღის შედეგები (sp არ არის = დღეს). ?week=9 — კვირის ჯამი მოთამაშეებით.
დასრულებული დღე აღარ იცვლება, ამიტომ CDN-ში დიდხანს ინახება; დღევანდელი 30 წამი."""
import json
import os
import sys
import time
from http.server import BaseHTTPRequestHandler
from urllib.parse import parse_qs, urlparse

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "_lib"))

import day_feed  # noqa: E402
import espn_feed  # noqa: E402

_mem = {}


class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        q = parse_qs(urlparse(self.path).query)
        raw = (q.get("sp") or [""])[0]
        done = False
        try:
            sp = int(raw) if raw else 0
            wk = int((q.get("week") or ["0"])[0])
            key = ("week", wk) if wk else sp
            hit = _mem.get(key)
            if hit and time.time() - hit[0] < (3600 if hit[2] else 15):
                body, done = hit[1], hit[2]
            else:
                league = espn_feed.connect(espn_feed.load_config())
                want = sp or max(1, int(getattr(league, "scoringPeriodId", 0) or 1))
                data = day_feed.week(league, wk) if wk else day_feed.build(league, want)
                if data is None:
                    raise LookupError("ეს დღე ჯერ არ დამდგარა")
                done = data["done"]
                body = json.dumps(data, ensure_ascii=False).encode("utf-8")
                _mem[key] = (time.time(), body, done)
            code = 200
        except (ValueError, LookupError) as e:
            body, code = json.dumps({"error": str(e)}, ensure_ascii=False).encode("utf-8"), 404
        except Exception as e:
            body, code = json.dumps({"error": str(e)}, ensure_ascii=False).encode("utf-8"), 502
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        cache = "public, s-maxage=86400, stale-while-revalidate=604800" if done else "public, s-maxage=30, stale-while-revalidate=120"
        self.send_header("Cache-Control", cache if code == 200 else "no-store")
        self.end_headers()
        self.wfile.write(body)
