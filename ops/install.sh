#!/usr/bin/env bash
# Install the web server (systemd user unit) and its port firewall (system unit, uses sudo) from ops/.env.
set -euo pipefail
ops="$(cd "$(dirname "$0")" && pwd)"
[[ -f "$ops/.env" ]] || { echo "missing $ops/.env (copy ops/.env.example)" >&2; exit 1; }
source "$ops/.env"
if [[ -n "${MIDI_LIBRARY_DIR+set}" ]]; then
  [[ "$MIDI_LIBRARY_DIR" == /* && -r "$MIDI_LIBRARY_DIR" && -x "$MIDI_LIBRARY_DIR" && -d "$MIDI_LIBRARY_DIR" ]] \
    || { echo "MIDI_LIBRARY_DIR must be the absolute path of a readable folder, or left out" >&2; exit 1; }
fi
caddy_bin="$(command -v caddy)" || { echo "caddy is not installed" >&2; exit 1; }
user_units="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user"

sudo install -m 0755 "$ops/firewall.sh" /usr/local/sbin/practice-piano-firewall.sh
sudo tee /etc/systemd/system/practice-piano-firewall.service >/dev/null <<UNIT
[Unit]
Description=Practice Piano port firewall (localhost and reverse proxy only)
After=network-online.target
Wants=network-online.target

[Service]
Type=oneshot
EnvironmentFile=$ops/.env
ExecStart=/usr/local/sbin/practice-piano-firewall.sh
RemainAfterExit=yes

[Install]
WantedBy=multi-user.target
UNIT
sudo systemctl daemon-reload
sudo systemctl enable practice-piano-firewall.service
sudo systemctl restart practice-piano-firewall.service

mkdir -p "$user_units"
cat > "$user_units/practice-piano.service" <<UNIT
[Unit]
Description=Practice Piano static web server
After=network-online.target
Wants=network-online.target

[Service]
EnvironmentFile=$ops/.env
ExecStart=$caddy_bin run --adapter caddyfile --config $ops/Caddyfile
Restart=on-failure
RestartSec=3
MemoryMax=256M
NoNewPrivileges=yes

[Install]
WantedBy=default.target
UNIT
systemctl --user daemon-reload
systemctl --user enable practice-piano.service
systemctl --user restart practice-piano.service
