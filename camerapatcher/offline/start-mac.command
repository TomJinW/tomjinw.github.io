#!/bin/sh
# double-click: serve this folder and open the page
cd "$(dirname "$0")" && exec python3 serve.py
