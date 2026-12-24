"""Local-only BeatCode launcher. Never sends scripts or recordings off the device."""
import argparse
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit
import mimetypes
from pathlib import Path
import threading
import webbrowser

from compiler import ROOT, Diagnostic, compile_song, gcc_path
from ir import BUILTINS, SOUNDS, SLOTS, DEFAULT_SAMPLES


def sound_path(name):
    # Only serve the project's own effects, never arbitrary local files.
    if name not in BUILTINS:
        raise ValueError("Unknown sound")
    return ROOT / "audio" / (DEFAULT_SAMPLES.get(name, name) + ".wav")


LOCK = threading.BoundedSemaphore(2)


def library():
    examples = {file.stem: file.read_text(encoding="utf8")
                for file in sorted((ROOT / "examples").glob("*.beat"))}
    return {"examples": examples, "sounds": SOUNDS, "slots": SLOTS, "assets": BUILTINS}


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def reply(self, data, mime="application/json", status=200):
        if not isinstance(data, bytes):
            data = json.dumps(data, ensure_ascii=True).encode()
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options","nosniff")
        self.send_header("Content-Security-Policy", "default-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'")
        self.end_headers()
        self.wfile.write(data)

    def valid_host(self):
        return self.headers.get("Host") == f"127.0.0.1:{self.server.server_port}"

    def do_GET(self):
        if not self.valid_host():
            return self.reply({}, status=403)
        path = urlsplit(self.path).path
        if path == "/library":
            return self.reply(library())
        if path == "/":
            path = "/index.html"
        assets = {"/"+p.name:p for p in (ROOT/"web").iterdir() if p.is_file()}
        assets.update({f"/audio/{n}.wav": sound_path(n) for n in BUILTINS})
        file = assets.get(path)
        if not file or not file.is_file():
            return self.reply({}, status=404)
        mime = {".js":"text/javascript", ".css":"text/css", ".wav":"audio/wav"}.get(file.suffix)
        self.reply(file.read_bytes(), mime or mimetypes.guess_type(file)[0] or "application/octet-stream")

    def do_POST(self):
        if (not self.valid_host() or self.headers.get("Origin") != "http://" + self.headers.get("Host","")
            or self.path != "/compile" or self.headers.get("Content-Type") != "application/json"):
            return self.reply({}, status=403)
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= 96000:
                raise ValueError()
            body = json.loads(self.rfile.read(length))
            src = body["source"]
            if not isinstance(src,str):
                raise TypeError()
            src.encode("utf-8")
        except (TypeError, KeyError, ValueError):
            return self.reply({"error":"Invalid request"}, status=400)
        if not LOCK.acquire(False):
            return self.reply({"error":"Compiler busy. Try again."}, status=429)
        try:
            song = compile_song(src, inputs=body.get("inputs", ""), include_records=True)
            self.reply(song)
        except Diagnostic as err:
            self.reply({"error":str(err), "line":err.line, "stage":err.stage},status=422)
        finally:
            LOCK.release()


def serve(port=0, auto=True, demo=False):
    print("GCC:", gcc_path(), flush=True)
    with ThreadingHTTPServer(("127.0.0.1", port), Handler) as server:
        url = f"http://127.0.0.1:{server.server_port}/"
        if demo:
            url += "#demo"
        print("BeatCode", url, "  |  Ctrl+C to stop", flush=True)
        if auto:
            webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    args = argparse.ArgumentParser()
    args.add_argument("--port", type=int, default=0)
    args.add_argument("--no-browser", action="store_true")
    args.add_argument("--demo", action="store_true", help="Open the seven-section English demo")
    options = args.parse_args()
    serve(options.port, not options.no_browser, options.demo)
