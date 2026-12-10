from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial
import webbrowser
import threading
from urllib.request import urlopen

root = Path(__file__).resolve().parent
dist_dir = root / 'dist'
serve_dir = dist_dir if (dist_dir / 'index.html').exists() else root

class AtelierHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cross-Origin-Opener-Policy', 'same-origin')
        self.send_header('Cross-Origin-Embedder-Policy', 'require-corp')
        super().end_headers()

class AtelierServer(ThreadingHTTPServer):
    request_queue_size = 64

handler = partial(AtelierHandler, directory=str(serve_dir))
url = 'http://127.0.0.1:4388/'
try:
    server = AtelierServer(('127.0.0.1', 4388), handler)
except OSError:
    try:
        if 'M4ST Sky-City' in urlopen(url, timeout=2).read().decode():
            webbrowser.open(url)
            raise SystemExit
    except OSError:
        pass
    server = AtelierServer(('127.0.0.1', 0), handler)
    url = 'http://127.0.0.1:' + str(server.server_port) + '/'

threading.Timer(0.45, webbrowser.open, args=(url,)).start()
server.serve_forever()
