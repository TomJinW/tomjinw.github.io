#!/usr/bin/env python3
"""Serve this folder on 127.0.0.1 and open it in the default browser.
Only Python 3's standard library. Ctrl+C to stop.

    python3 serve.py              (Windows: py -3 serve.py)
    python3 serve.py --no-browser
"""
import http.server
import os
import sys
import threading
import webbrowser

PORT = 47322  # an unusual port; if it is taken, any free one


class Handler(http.server.SimpleHTTPRequestHandler):
    # the types the pages need, whatever the system's MIME tables say
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
                      '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
                      '.css': 'text/css; charset=utf-8', '.json': 'application/json',
                      '.txt': 'text/plain; charset=utf-8'}

    def log_message(self, *args):
        pass  # quiet


def main():
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    try:
        server = http.server.ThreadingHTTPServer(('127.0.0.1', PORT), Handler)
    except OSError:
        server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Handler)
    url = f'http://127.0.0.1:{server.server_address[1]}/'
    print(f'GB口袋趣照 汉化补丁网页：{url}')
    print('关闭这个窗口或按 Ctrl+C 停止。')
    if '--no-browser' not in sys.argv:
        threading.Timer(0.5, webbrowser.open, (url,)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == '__main__':
    main()
