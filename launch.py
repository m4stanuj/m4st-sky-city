from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial
import webbrowser
import threading
from urllib.request import urlopen
folder = Path(__file__).resolve().parent
class AtelierServer(ThreadingHTTPServer):
    request_queue_size = 64

handler = partial(SimpleHTTPRequestHandler, directory=str(folder))
url = 'http://127.0.0.1:4388/'
try:
    server = AtelierServer(('127.0.0.1', 4388), handler)
except OSError:
    try:
        if 'The Sky Atelier' in urlopen(url,timeout=2).read().decode():
            webbrowser.open(url)
            raise SystemExit
    except OSError:
        pass
    server = AtelierServer(('127.0.0.1', 0), handler)
    url = 'http://127.0.0.1:' + str(server.server_port) + '/'
threading.Timer(0.45, webbrowser.open, args=(url,)).start()
server.serve_forever()
