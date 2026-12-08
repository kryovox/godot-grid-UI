#!/bin/bash
set -euo pipefail
export DISPLAY=:77
Xvfb :77 -screen 0 1600x1000x24 -nolisten tcp -noreset &
xpid=$!
trap 'kill "${vpid:-}" "${fpid:-}" "$xpid" 2>/dev/null || true' EXIT
for attempt in $(seq 1 50); do xdpyinfo -display :77 >/dev/null 2>&1 && break; sleep .2; done
fluxbox -display :77 >/dev/null 2>&1 &
fpid=$!
x11vnc -display :77 -rfbport 5908 -localhost -nopw -forever -shared -noxdamage -repeat -quiet &
vpid=$!
wait -n "$xpid" "$fpid" "$vpid"
