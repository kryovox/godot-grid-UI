#!/bin/bash
# First installation. Refuse an in-place update while a user's editor may be open.
set -euo pipefail
if systemctl is-active --quiet godot-grid-portal.service; then
  echo 'Grid Studio is running. Save work and stop its services before updating.' >&2
  exit 1
fi
test -x /opt/godot-grid/runtime/node/bin/node
test -s /opt/godot-grid/workspace/dist/index.html
test -s /opt/godot-grid/portal.env
if ! id godotgrid >/dev/null 2>&1; then
  useradd --system --home-dir /var/lib/godot-grid/profile --create-home --shell /usr/sbin/nologin godotgrid
fi
install -d -o godotgrid -g godotgrid -m 700 /var/lib/godot-grid/profile /var/lib/godot-grid/projects /var/lib/godot-grid/uploads
chown godotgrid:godotgrid /var/lib/godot-grid
chmod 700 /var/lib/godot-grid
chmod 755 /opt/godot-grid/deploy/desktop.sh
install -m 644 /opt/godot-grid/deploy/godot-grid-desktop.service /etc/systemd/system/godot-grid-desktop.service
install -m 644 /opt/godot-grid/deploy/godot-grid-portal.service /etc/systemd/system/godot-grid-portal.service
systemctl daemon-reload
systemctl enable --now godot-grid-desktop.service godot-grid-portal.service
