#!/usr/bin/env bash
# Install the web server (systemd user unit) and its port firewall (system unit, uses sudo) from ops/.env.
set -euo pipefail
ops="$(cd "$(dirname "$0")" && pwd)"
[[ -f "$ops/.env" ]] || { echo "missing $ops/.env (copy ops/.env.example)" >&2; exit 1; }
source "$ops/.env"
: "${PORT:?set PORT in ops/.env}" "${APP_ROOT:?set APP_ROOT in ops/.env}" "${TRAEFIK_ADDR:?set TRAEFIK_ADDR in ops/.env}"
config_dir="${XDG_CONFIG_HOME:-$HOME/.config}/practice-piano"

reject() {
  echo "$1" >&2
  exit 1
}

check_library() {
  [[ "$MIDI_LIBRARY_DIR" == /* && -d "$MIDI_LIBRARY_DIR" && -r "$MIDI_LIBRARY_DIR" && -x "$MIDI_LIBRARY_DIR" ]] \
    || reject "MIDI_LIBRARY_DIR must be the absolute path of a readable folder, or left out"
  [[ ! "$MIDI_LIBRARY_DIR" =~ /[._] ]] \
    || reject "MIDI_LIBRARY_DIR must not be inside a folder whose name starts with . or _"
}

write_settings() {
  local name
  for name in "$@"; do
    [[ -n "${!name+set}" ]] || continue
    [[ ! "${!name}" =~ [\"\\\$\{\}] ]] || reject "$name contains a character that is not supported"
    printf '%s="%s"\n' "$name" "${!name}"
  done
}

[[ -z "${MIDI_LIBRARY_DIR+set}" ]] || check_library
settings="$(write_settings PORT APP_ROOT TRAEFIK_ADDR MIDI_LIBRARY_DIR)"
firewall_settings="$(write_settings PORT TRAEFIK_ADDR)"
firewall_env=/etc/practice-piano-firewall.env
caddy_bin="$(command -v caddy)" || { echo "caddy is not installed" >&2; exit 1; }
user_units="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user"

mkdir -p "$config_dir"
printf '%s\n' "$settings" > "$config_dir/env"
cp "$ops/Caddyfile" "$config_dir/Caddyfile"

sudo install -m 0644 /dev/null "$firewall_env"
printf '%s\n' "$firewall_settings" | sudo tee "$firewall_env" >/dev/null
sudo install -m 0755 "$ops/firewall.sh" /usr/local/sbin/practice-piano-firewall.sh
sudo tee /etc/systemd/system/practice-piano-firewall.service >/dev/null <<UNIT
[Unit]
Description=Practice Piano port firewall (localhost and reverse proxy only)
After=network-online.target
Wants=network-online.target

[Service]
Type=oneshot
EnvironmentFile=$firewall_env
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
EnvironmentFile=$config_dir/env
ExecStart=$caddy_bin run --adapter caddyfile --config $config_dir/Caddyfile
Restart=on-failure
RestartSec=3
MemoryMax=256M
NoNewPrivileges=yes
PrivateTmp=yes
ProtectSystem=strict
ProtectHome=read-only

[Install]
WantedBy=default.target
UNIT
systemctl --user daemon-reload
systemctl --user enable practice-piano.service
systemctl --user restart practice-piano.service
