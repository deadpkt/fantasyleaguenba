# -*- coding: utf-8 -*-
"""POST /api/discord — Discord-ის ბრძანებები (/live, /გუნდი და სხვა; თვითონ პასუხები: bot/commands.py).

Discord 3 წამში ელოდება პასუხს, ბარათის დახატვა კი ხანდახან მეტს ითხოვს. ამიტომ ფუნქცია თავის თავს იძახებს
მეორედ (?run=1), რომელიც პასუხს ცალკე ითვლის, და Discord-ს მაშინვე ეუბნება „thinking…“.
მეორე გამოძახებაც Discord-ის იმავე ხელმოწერით მოწმდება, ამიტომ სხვა ვერავინ გაუშვებს.

გარემოს ცვლადი: DISCORD_PUBLIC_KEY (Developer Portal → General Information → Public Key)"""
import http.client
import json
import os
import sys
import time
from http.server import BaseHTTPRequestHandler
from urllib.parse import parse_qs, urlparse

from nacl.exceptions import BadSignatureError
from nacl.signing import VerifyKey

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "bot"))

SITE = (os.environ.get("SITE_URL") or "https://fantasyleaguenba.vercel.app").rstrip("/")
MAX_BODY, MAX_AGE = 100_000, 300
PING, COMMAND, AUTOCOMPLETE = 1, 2, 4


def verified(raw, signature, timestamp):
    try:
        key = VerifyKey(bytes.fromhex((os.environ.get("DISCORD_PUBLIC_KEY") or "").strip()))
        key.verify(timestamp.encode() + raw, bytes.fromhex(signature))
        return abs(time.time() - int(timestamp)) < MAX_AGE
    except (BadSignatureError, ValueError, TypeError):
        return False


def start(raw, signature, timestamp):
    """უშვებს მეორე გამოძახებას და პასუხს არ ელოდება."""
    u = urlparse(SITE)
    conn = (http.client.HTTPSConnection if u.scheme == "https" else http.client.HTTPConnection)(u.netloc, timeout=1)
    try:
        conn.request("POST", "/api/discord?run=1", raw, {"Content-Type": "application/json", "X-Signature-Ed25519": signature,
                                                        "X-Signature-Timestamp": timestamp})
        conn.sock.settimeout(.5)
        conn.getresponse()
    except TimeoutError:
        pass  # ასეც უნდა იყოს: მოთხოვნა წავიდა, პასუხი კი არ გვჭირდება
    finally:
        conn.close()


def respond(raw, headers, run):
    signature, timestamp = headers.get("X-Signature-Ed25519") or "", headers.get("X-Signature-Timestamp") or ""
    if not verified(raw, signature, timestamp):
        return 401, {"error": "invalid request signature"}
    body = json.loads(raw)
    if body["type"] == PING:
        return 200, {"type": 1}
    if body["type"] == AUTOCOMPLETE:
        import commands
        return 200, {"type": 8, "data": {"choices": commands.suggest(body["data"])}}
    if body["type"] != COMMAND:
        return 400, {"error": "unknown type"}
    if run:
        import commands
        commands.answer(body)
        return 200, {}
    try:
        start(raw, signature, timestamp)
    except OSError as e:
        print(f"ბრძანება ვერ გაეშვა: {type(e).__name__}: {e}")
        return 200, {"type": 4, "data": {"content": "ახლა ვერ გიპასუხე, ცოტა ხანში სცადე.", "flags": 64}}
    return 200, {"type": 5}


class handler(BaseHTTPRequestHandler):
    def do_POST(self):
        size = int(self.headers.get("Content-Length") or 0)
        try:
            run = "run" in parse_qs(urlparse(self.path).query)
            code, out = respond(self.rfile.read(size), self.headers, run) if size <= MAX_BODY else (413, {"error": "too large"})
        except Exception as e:
            print(f"discord: {type(e).__name__}: {e}")
            code, out = 500, {"error": "failed"}
        data = json.dumps(out, ensure_ascii=False).encode("utf-8")
        try:
            self.send_response(code)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
        except ConnectionError:
            pass  # პირველმა გამოძახებამ აღარ დაგველოდა
