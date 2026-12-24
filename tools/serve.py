"""Local game preview and browser test server."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import sys


class PreviewServer(ThreadingHTTPServer):
    # Older Python releases queue only five simultaneous connections.
    request_queue_size = 128


if __name__ == "__main__":
    root = Path(__file__).resolve().parents[1]
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8195
    handler = partial(SimpleHTTPRequestHandler, directory=str(root))
    with PreviewServer(("127.0.0.1", port), handler) as server:
        print(f"Perfect Player  http://127.0.0.1:{port}/", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
