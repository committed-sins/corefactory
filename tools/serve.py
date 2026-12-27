"""Small local web server for CoreFactory. Usage: python tools/serve.py [port] [--lan] [--open]"""
import functools
import http.server
import pathlib
import socket
import sys
import webbrowser

ROOT = pathlib.Path(__file__).resolve().parent.parent


class Handler(http.server.SimpleHTTPRequestHandler):
    # Windows may map .js to text/plain in the registry, which breaks ES modules.
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript", ".css": "text/css", ".webmanifest": "application/manifest+json", ".html": "text/html; charset=utf-8",
    }

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def send_head(self):
        if any(part.startswith(".") for part in self.path.split("?")[0].split("/")):
            self.send_error(404)
            return None
        return super().send_head()

    def log_message(self, *args):
        pass


def main():
    args = sys.argv[1:]
    port = next((int(a) for a in args if a.isdigit()), 5174)
    lan = "--lan" in args
    server = http.server.ThreadingHTTPServer(
        ("0.0.0.0" if lan else "127.0.0.1", port), functools.partial(Handler, directory=str(ROOT)))
    url = f"http://localhost:{port}/"
    print(f"CoreFactory: {url}  (Strg+C beendet)")
    if lan:
        print(f"Im WLAN:     http://{socket.gethostbyname(socket.gethostname())}:{port}/")
    if "--open" in args:
        webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
