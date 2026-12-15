#!/bin/sh
# Allow PORT only from localhost and TRAEFIK_ADDR. Idempotent, and the port is never briefly open.
set -eu
: "${PORT:?set PORT}"
: "${TRAEFIK_ADDR:?set TRAEFIK_ADDR to the reverse proxy IP}"
CHAIN=PRACTICE_PIANO
NEXT=PRACTICE_PIANO_NEXT

unhook_chain() {
  "$1" -S INPUT | grep -- " -j $2\$" | sed 's/^-A/-D/' | while read -r rule; do
    "$1" $rule
  done
}

guard_port() {
  tables=$1
  unhook_chain "$tables" "$NEXT"
  "$tables" -N "$NEXT" 2>/dev/null || "$tables" -F "$NEXT"
  "$tables" -A "$NEXT" -i lo -j RETURN
  if [ "$tables" = iptables ]; then iptables -A "$NEXT" -s "$TRAEFIK_ADDR" -j RETURN; fi
  "$tables" -A "$NEXT" -j DROP
  "$tables" -I INPUT 1 -p tcp --dport "$PORT" -j "$NEXT"
  unhook_chain "$tables" "$CHAIN"
  "$tables" -F "$CHAIN" 2>/dev/null || true
  "$tables" -X "$CHAIN" 2>/dev/null || true
  "$tables" -E "$NEXT" "$CHAIN"
}

guard_port iptables
guard_port ip6tables
echo "port $PORT: localhost and $TRAEFIK_ADDR only"
