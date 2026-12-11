"""Authenticated static server for public/ (pages and data). Refuses to start without credentials: the data is not public.
Env: DASH_USER, DASH_PASSWORD (required), PORT (default 8080). Stdlib only."""
import base64, hmac, os, sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "public")


def check(header, user, pw):
    if not header or not header.startswith("Basic "):
        return False
    try:
        u, _, p = base64.b64decode(header[6:]).decode().partition(":")
    except Exception:
        return False
    return hmac.compare_digest(u.encode(), user.encode()) & hmac.compare_digest(p.encode(), pw.encode())


def make_handler(user, pw):
    class H(SimpleHTTPRequestHandler):
        def __init__(self, *a, **k):
            super().__init__(*a, directory=ROOT, **k)

        def do_GET(self):
            if self.path == "/health":
                self.send_response(200); self.end_headers(); self.wfile.write(b"ok"); return
            if not check(self.headers.get("Authorization"), user, pw):
                self.send_response(401); self.send_header("WWW-Authenticate", 'Basic realm="HZL inventory demo (simulated data)"')
                self.end_headers(); self.wfile.write(b"Authentication required"); return
            super().do_GET()

        def end_headers(self):
            self.send_header("Cache-Control", "no-store"); self.send_header("X-Data-Label", "SIMULATED")
            super().end_headers()
    return H


def main():
    user, pw = os.environ.get("DASH_USER"), os.environ.get("DASH_PASSWORD")
    if not user or not pw:
        sys.exit("DASH_USER and DASH_PASSWORD must be set: pages and data are server-authenticated and are not served publicly.")
    port = int(os.environ.get("PORT", "8080"))
    ThreadingHTTPServer(("0.0.0.0", port), make_handler(user, pw)).serve_forever()


if __name__ == "__main__":
    main()
