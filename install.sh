#!/bin/sh
# Installs Longline BBS on a Linux machine. Run it again from a newer copy to upgrade; your board is left alone.
#
#   sudo ./install.sh --domain bbs.example.org   open it to the Internet, with HTTPS
#   sudo ./install.sh                            this machine only
#   sudo ./install.sh --lan                      everyone on the local network, without encryption
#
#   --no-ssh             leave SSH off. It comes on, at port 2222: the text side of the board, encrypted
#   --no-telnet          leave Telnet off. It comes on, at port 2323, and has no encryption
#   --ssh, --telnet      turn one on for a board that has it off
#   --with-node          use a private copy of Node.js even if the machine has one
#   --uninstall          remove the program and keep the board
#
# To answer no questions, set LONGLINE_SYSOP and LONGLINE_PASSWORD.
set -eu
PREFIX=${PREFIX:-/opt/longline}; DATA=${DATA:-/var/lib/longline}; CONF=${CONF:-/etc/longline.conf}; BACKUPS=${BACKUPS:-/var/backups/longline}; BIN=${BIN:-/usr/local/bin/longline}; UNITS=${UNITS:-/etc/systemd/system}; CADDY=${CADDY:-/etc/caddy}; NODE_MAJOR=24
src=$(dirname "$(readlink -f "$0")")
say() { printf '%s\n' "$*"; }; die() { say "$*" >&2; exit 1; }; have() { command -v "$1" >/dev/null 2>&1; }
usage() { sed -n '2,15s/^# \{0,1\}//p' "$0"; }
domain=; lan=; telnet=; notelnet=; ssh=; nossh=; node=; remove=
while [ $# -gt 0 ]; do case $1 in
  --domain) [ $# -gt 1 ] || die "Say which: --domain bbs.example.org"; domain=$2; shift ;; --domain=*) domain=${1#*=} ;;
  --lan) lan=1 ;; --telnet) telnet=1 ;; --no-telnet) notelnet=1 ;; --ssh) ssh=1 ;; --no-ssh) nossh=1 ;; --with-node) node=1 ;; --uninstall) remove=1 ;; -h|--help) usage; exit 0 ;; *) say "There is no option $1."; say; usage; exit 2 ;;
esac; shift; done
[ -z "$telnet" ] || [ -z "$notelnet" ] || die "Choose --telnet or --no-telnet, not both."
[ -z "$ssh" ] || [ -z "$nossh" ] || die "Choose --ssh or --no-ssh, not both."
[ "$(id -u)" = 0 ] || die "Run this with sudo."
[ ! -L "$PREFIX" ] || PREFIX=$(readlink -f "$PREFIX")
systemd=; [ -d /run/systemd/system ] && systemd=1

if [ -n "$remove" ]; then
  [ -n "$systemd" ] && systemctl disable --now longline.service longline-backup.timer 2>/dev/null || true
  rm -f "$UNITS/longline.service" "$UNITS/longline-backup.service" "$UNITS/longline-backup.timer" "$BIN" "$CADDY/longline.caddy"; rm -rf "$PREFIX" "$PREFIX.new" "$PREFIX.out" "$PREFIX.before"
  [ -f "$CADDY/Caddyfile" ] && sed -i '\#^import .*/longline\.caddy$#d' "$CADDY/Caddyfile"
  [ -n "$systemd" ] && { systemctl daemon-reload; systemctl reload caddy 2>/dev/null || true; }
  say "Longline BBS is removed. Your board is still in $DATA, its settings in $CONF and its backups in $BACKUPS."; exit 0
fi
domain=$(printf %s "$domain" | sed 's#^https\{0,1\}://##; s#/.*$##' | tr '[:upper:]' '[:lower:]')
[ -z "$domain" ] || printf %s "$domain" | grep -Eq '^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9]$' || die "$domain does not look like a domain name."
[ -z "$domain" ] || [ -z "$lan" ] || die "Choose --domain or --lan, not both."

[ ! -e "$BACKUPS" ] || [ -d "$BACKUPS" ] || die "$BACKUPS is a file, and backups need a folder there. It may be a backup itself, so it was left alone. Move it somewhere safe, then run this again."

# ---- packages ----
install_() { if have apt-get; then DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends "$@"; elif have dnf; then dnf install -y "$@"; elif have pacman; then pacman -S --noconfirm --needed "$@"; elif have zypper; then zypper --non-interactive install "$@"; else return 1; fi; }
if have apt-get; then apt-get update >/dev/null 2>&1 || true; fi
have curl || install_ curl ca-certificates || die "Install curl, then run this again."
have ffmpeg || install_ ffmpeg >/dev/null 2>&1 || say "Note: ffmpeg could not be installed, so Videos will only take MP4 and WebM, and Music only MP3, M4A, OGG, FLAC and WAV."
have script || install_ bsdutils >/dev/null 2>&1 || install_ util-linux-script >/dev/null 2>&1 || say "Note: the 'script' program is missing, so doors will not work."
have setpriv || install_ util-linux >/dev/null 2>&1 || die "The setpriv program is missing. Install util-linux."

# ---- the program ----
# All of the new version is put together in a folder beside the old one, and looked through. Until it takes the old one's place, in one step, nothing about the old one has changed.
NEW=$PREFIX.new; OLD=$PREFIX.before; t=; staged=
finish() { r=$?; trap - EXIT; [ -z "$t" ] || rm -rf "$t"; if [ -n "$staged" ]; then rm -rf "$NEW"; [ -d "$PREFIX" ] || [ ! -d "$PREFIX.out" ] || mv -T "$PREFIX.out" "$PREFIX"; [ "$r" = 0 ] || say "The installation stopped before anything was replaced. What was here before is as it was." >&2; fi; exit "$r"; }
trap finish EXIT; trap 'exit 1' HUP INT TERM
is() { sed -n 's/^ *"version": "\([^"]*\)".*/\1/p' "$1/package.json" 2>/dev/null || true; }
# The version that was replaced becomes the way back, when it is another one and the board has answered with it. The same version installed again, as to change an
# option, and one that never answered, leave the way back as it was. $1 is what was replaced.
keep() { a=$(is "$1"); if [ -n "$a" ] && [ "$a" != "$(is "$PREFIX")" ] && { [ "$(cat "$1/.unproven" 2>/dev/null)" != "$a" ] || [ ! -d "$OLD" ]; }; then rm -rf "$OLD"; mv -T "$1" "$OLD"; [ -z "$snapshot" ] || printf '%s\n' "$snapshot" > "$OLD/.goes-with"; else rm -rf "$1"; fi; }
# One that was cut short in the middle of its last step is put right first. What is still being put together has a file .staged in it.
OUT=$PREFIX.out; snapshot=
if [ ! -d "$PREFIX" ]; then for x in "$OUT" "$OLD"; do if [ -d "$x" ]; then mv -T "$x" "$PREFIX"; break; fi; done; fi
if [ -d "$NEW" ] && [ ! -e "$NEW/.staged" ] && [ -d "$PREFIX" ]; then keep "$NEW"; fi; [ ! -d "$OUT" ] || keep "$OUT"; rm -f "$PREFIX/.staged"
staged=1; rm -rf "$NEW"; mkdir -p "$NEW" "$DATA"; : > "$NEW/.staged"
fits() { "$1" -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>22||(a===22&&b>=13)?0:1)' 2>/dev/null; }
if [ -z "$node" ]; then node=1; for n in "$PREFIX/node/bin/node" node nodejs; do if have "$n" && fits "$n"; then node=; break; fi; done; fi
if [ -n "$node" ]; then
  case $(uname -m) in x86_64) a=x64 ;; aarch64) a=arm64 ;; *) die "nodejs.org has no build for $(uname -m). Install Node.js 22.13 or newer yourself, then run this again." ;; esac
  t=$(mktemp -d); base=https://nodejs.org/dist/latest-v$NODE_MAJOR.x
  say "Fetching Node.js $NODE_MAJOR for $a"; curl -fsSL "$base/SHASUMS256.txt" -o "$t/sums" || die "nodejs.org could not be reached."
  f=$(grep -o "node-v[0-9.]*-linux-$a.tar.gz" "$t/sums" | head -1); curl -fsSL "$base/$f" -o "$t/$f" || die "The download failed."
  (cd "$t" && grep " $f\$" sums | sha256sum -c - >/dev/null) || die "The download did not match its checksum."
  mkdir -p "$NEW/node"; tar -xzf "$t/$f" -C "$NEW/node" --strip-components=1 --no-same-owner
elif [ -d "$PREFIX/node" ]; then cp -a "$PREFIX/node" "$NEW/node"; fi
id longline >/dev/null 2>&1 || useradd --system --home-dir "$DATA" --shell /usr/sbin/nologin longline
DIRS='bin lib web modules docs deploy'; FILES='package.json README.md LICENSE CREDITS.md THIRD-PARTY.md CHANGELOG.md SECURITY.md install.sh'
for d in $DIRS; do cp -R "$src/$d" "$NEW/$d"; done
for f in $FILES; do cp "$src/$f" "$NEW/"; done
chown -R root:root "$NEW"; chmod -R u=rwX,go=rX "$NEW"
if have diff; then for f in $DIRS $FILES; do diff -rq "$src/$f" "$NEW/$f" >/dev/null || die "The new version could not be copied whole."; done; fi
version=$(is "$NEW"); was=$(is "$PREFIX")
"$NEW/bin/longline" help > "$NEW/.says" || die "Node.js does not run here. Try again with --with-node."; head -1 "$NEW/.says" | grep -qF "$version" || die "This package is not whole: it says two different versions. Download it again."; rm -f "$NEW/.says"
chown longline:longline "$DATA"; chmod 750 "$DATA"; [ ! -d "$DATA/modules" ] || chown -hR longline:longline "$DATA/modules"; [ ! -d "$DATA/offsite" ] || chown -R longline:longline "$DATA/offsite" # rclone run by root rewrites its settings as root's
install -d -o longline -g longline -m 750 "$BACKUPS"
# The board as it is with the old version, which goes together with $OLD if you want to go back. The new version makes this backup, and changes nothing in the board,
# so it does not matter what state the old one is in. Whether there has to be one depends on the board alone.
board=$( [ ! -r "$CONF" ] || . "$CONF"; printf %s "${LONGLINE_DATA:-$DATA}" )
asboard() { if [ "$(id -un)" = longline ]; then "$@"; else (cd / && exec setpriv --reuid=longline --regid=longline --init-groups "$@"); fi; }
if [ -f "$board/board.db" ] && [ "$was" != "$version" ]; then
  back=; if [ -z "$was" ]; then snapshot=$BACKUPS/longline-before-install-$(date +%Y-%m-%d-%H%M%S).tar.gz # which version it was cannot be told, so it takes no other's place
  elif [ "$(printf '%s\n%s\n' "$was" "$version" | sort -V | head -1)" = "$version" ]; then back=1; snapshot=$BACKUPS/longline-$was-before-going-back.tar.gz; else snapshot=$BACKUPS/longline-before-$version.tar.gz; fi
  if ! asboard "$NEW/bin/longline" backup "$snapshot" --database --here --as-is --data "$board"; then
    [ -n "$back" ] || die "The board could not be backed up first, so $version was not installed."
    snapshot=; say "Going back to $version without a backup of the board as it is now." # it may be why
  fi
fi
[ -z "$systemd" ] || printf %s "$version" > "$NEW/.unproven" # until the board has answered
if [ -d "$PREFIX" ]; then
  if mv --exchange -T "$NEW" "$PREFIX" 2>/dev/null; then staged=; gone=$NEW # both change places at once, where the system can
  else mv -T "$PREFIX" "$OUT" || die "$PREFIX cannot be moved, so nothing was replaced."; mv -T "$NEW" "$PREFIX" || { mv -T "$OUT" "$PREFIX"; die "$PREFIX could not be replaced."; }; staged=; gone=$OUT; fi
  # Anything else that somebody keeps in that folder stays in it.
  for x in "$gone"/* "$gone"/.[!.]*; do [ -e "$x" ] || continue; case " $DIRS $FILES node .staged .unproven .goes-with " in *" ${x##*/} "*) ;; *) [ -e "$PREFIX/${x##*/}" ] || mv "$x" "$PREFIX/" ;; esac; done
  keep "$gone"
else mkdir -p "$(dirname "$PREFIX")"; mv -T "$NEW" "$PREFIX"; staged=; fi
rm -f "$PREFIX/.staged"

# ---- where it answers ----
setconf() { if grep -q "^#\{0,1\}$1=" "$CONF"; then sed -i "s|^#\{0,1\}$1=.*|$1=$2|" "$CONF"; else printf '%s=%s\n' "$1" "$2" >> "$CONF"; fi; }
fresh=; [ -f "$CONF" ] || { fresh=1; cat > "$CONF" <<C
# Where the board answers. Restart after a change: systemctl restart longline
# 127.0.0.1 is this machine only. 0.0.0.0 is everyone who can reach it.
LONGLINE_DATA=$DATA
LONGLINE_HTTP=127.0.0.1:8023
# SSH shows the same screens as Telnet, with encryption. To turn it off: LONGLINE_SSH=off
LONGLINE_SSH=127.0.0.1:2222
# Telnet has no encryption. To turn it off: LONGLINE_TELNET=off
LONGLINE_TELNET=127.0.0.1:2323
LONGLINE_SMTP=off
# Set this to 1 when Caddy or nginx is in front, and only then.
#LONGLINE_TRUST_PROXY=1
C
}
if [ -n "$fresh" ] && [ -z "$domain$lan" ] && [ -t 0 ]; then
  say; say "To open the board to the Internet, type its domain name, such as bbs.example.org."; printf 'Domain, or Enter for this machine only: '; read -r domain || domain=
  domain=$(printf %s "$domain" | sed 's#^https\{0,1\}://##; s#/.*$##' | tr '[:upper:]' '[:lower:]'); [ -z "$domain" ] || printf %s "$domain" | grep -Eq '^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9]$' || die "$domain does not look like a domain name. Run this again."
fi
if [ -n "$domain" ]; then setconf LONGLINE_HTTP 127.0.0.1:8023; setconf LONGLINE_TRUST_PROXY 1; fi
if [ -n "$lan" ]; then setconf LONGLINE_HTTP 0.0.0.0:8023; fi
# A board from before SSH keeps it closed until somebody asks for it.
grep -q '^LONGLINE_SSH=' "$CONF" || printf '# SSH shows the same screens as Telnet, with encryption.\nLONGLINE_SSH=off\n' >> "$CONF"
# A new board has SSH and Telnet wherever its pages can be reached. An upgrade leaves them as they were. [::] answers IPv4 and IPv6 alike.
everyone=0.0.0.0; ! grep -q . /proc/net/if_inet6 2>/dev/null || [ "$(cat /proc/sys/net/ipv6/bindv6only 2>/dev/null)" = 1 ] || everyone='[::]'
if [ -n "$notelnet" ]; then setconf LONGLINE_TELNET off; elif [ -n "$telnet" ] || { [ -n "$fresh" ] && [ -n "$domain$lan" ]; }; then setconf LONGLINE_TELNET "$everyone:2323"; fi
if [ -n "$nossh" ]; then setconf LONGLINE_SSH off; elif [ -n "$ssh" ] || { [ -n "$fresh" ] && [ -n "$domain$lan" ]; }; then setconf LONGLINE_SSH "$everyone:2222"; fi
# A port another program already has, such as 2222 on a Chromebook, moves to the next free one. The board's own ports stay where they are.
mine=; [ -z "$systemd" ] || mine=$(systemctl show -p MainPID --value longline.service 2>/dev/null || true); [ "$mine" != 0 ] || mine=
taken() {
  if have ss; then o=$(ss -Hltnp "sport = :$1" 2>/dev/null) || return 1; [ -n "$o" ] || return 1; [ -z "$mine" ] || ! printf %s "$o" | grep -q "pid=$mine,"; return; fi
  [ -z "$mine" ] && ! "$PREFIX/bin/longline" portfree "$1" # without ss, it can only tell while the board is not running
}
moveport() {
  at=$(sed -n "s/^LONGLINE_$1=//p" "$CONF" | tail -1); case $at in ''|off|*[!0-9.:a-zA-Z\[\]]*) return 0 ;; esac; p=${at##*:}; h=${at%:*}; [ "$h" != "$at" ] || h=127.0.0.1; taken "$p" || return 0
  n=$p; while [ "$n" -lt $((p + 40)) ]; do n=$((n + 1)); grep -Eq "^LONGLINE_[A-Z]+=([^#]*:)?$n\$" "$CONF" && continue; if ! taken "$n"; then setconf "LONGLINE_$1" "$h:$n"; say "Another program here already uses port $p, so $2 uses port $n instead."; return 0; fi; done
  say "Another program here already uses port $p, and no port near it is free. Choose one for $2 in $CONF."
}
moveport SSH SSH; moveport TELNET Telnet; moveport HTTP "the board"

# A short command for the sysop that always uses the right account, settings and data folder.
mkdir -p "$(dirname "$BIN")"; cat > "$BIN" <<C
#!/bin/sh
set -a; [ -r "$CONF" ] && . "$CONF"; LONGLINE_DATA="\${LONGLINE_DATA:-$DATA}"; set +a
if [ "\$1" = module ]; then # works on your own files, from the folder you are in; a module's code still runs as the board's account
  [ "\$(id -u)" != 0 ] || { LONGLINE_RUN_AS="\$(id -u longline):\$(id -g longline)"; export LONGLINE_RUN_AS; }
  case "\$2" in add|remove) if [ "\$(id -u)" = 0 ] && [ -d "\$LONGLINE_DATA/modules" ]; then chown -hR longline:longline "\$LONGLINE_DATA/modules"; fi;; esac
  case "\$(id -u):\$2" in 0:*|*:new|*:try|*:check|*:) exec "$PREFIX/bin/longline" "\$@";; esac
fi
case "\$(id -u):\$1" in 0:update|0:restore|0:offsite) exec "$PREFIX/bin/longline" "\$@";; esac # these install, stop the board or hand files over themselves
[ "\$(id -un)" = longline ] && exec "$PREFIX/bin/longline" "\$@"
[ "\$(id -u)" = 0 ] || { echo "Run this with sudo." >&2; exit 1; }
cd / && exec setpriv --reuid=longline --regid=longline --init-groups "$PREFIX/bin/longline" "\$@"
C
chmod 755 "$BIN"
if [ -n "$systemd" ] || [ -n "${UNITS_ONLY:-}" ]; then
  for u in longline.service longline-backup.service longline-backup.timer; do sed "s#/opt/longline#$PREFIX#g; s#/var/lib/longline#$DATA#g; s#/etc/longline.conf#$CONF#g; s#/var/backups/longline#$BACKUPS#g" "$PREFIX/deploy/$u" > "$UNITS/$u"; done
  # A port below 1024, such as 23 for Telnet or 22 for SSH, needs a permission the board does not have otherwise.
  if grep -Eq '^LONGLINE_(HTTP|SSH|TELNET|SMTP)=([^#]*:)?[0-9]{1,3}$' "$CONF" || grep -Eq '^LONGLINE_(HTTP|SSH|TELNET|SMTP)=([^#]*:)?10[01][0-9]$|^LONGLINE_(HTTP|SSH|TELNET|SMTP)=([^#]*:)?102[0-3]$' "$CONF"; then sed -i 's/^#\(AmbientCapabilities\)/\1/; s/^CapabilityBoundingSet=$/CapabilityBoundingSet=CAP_NET_BIND_SERVICE/' "$UNITS/longline.service"; fi
  [ -z "$systemd" ] || systemctl daemon-reload
fi

# ---- the sysop ----
code=0; boss=$("$BIN" hassysop) || code=$?
if [ "$code" = 3 ]; then # going back to an older version
  [ -z "$systemd" ] || systemctl stop longline.service 2>/dev/null || true; last=$BACKUPS/longline-before-$was.tar.gz; [ -n "$was" ] && [ -f "$last" ] || last=FILE
  say; say "Longline BBS $version is installed, and the board is stopped. It was last used with a newer version, so it needs the backup from before that:"; say "  sudo longline restore $last"; say "  sudo systemctl start longline"; exit 3
fi
if [ "$code" = 0 ]; then say; say "The sysop account is already set up: $boss. If you have forgotten its password: sudo longline passwd ${boss%%,*}"
else say; say "Now choose the sysop account. Use a password you use nowhere else."; if [ -n "${LONGLINE_SYSOP:-}" ]; then "$BIN" setup "$LONGLINE_SYSOP"; else "$BIN" setup; fi || die "The sysop account was not made. Run this again when you are ready."; fi
if [ -n "$domain" ]; then "$BIN" config public_url "https://$domain" >/dev/null; fi
if [ -n "$systemd" ]; then systemctl enable longline.service >/dev/null 2>&1; restarted=1; systemctl restart longline.service || restarted=; systemctl enable --now longline-backup.timer >/dev/null 2>&1; if systemctl start longline-backup.service; then saved=1; else saved=; fi; fi

# ---- does it answer? ----
up=1; other=
if [ -n "$systemd" ]; then
  # The board that answers has to be this version, and running as the service. An old one that would not stop can answer as well.
  up=; at=$(sed -n 's/^LONGLINE_HTTP=//p' "$CONF" | tail -1); port=${at##*:}; h=${at%:*}; case $h in "$at"|0.0.0.0|'[::]'|'') h=127.0.0.1 ;; esac
  n=0; while [ -n "$restarted" ] && [ "$n" -lt 60 ]; do for w in http https; do if says=$(curl -fsk -m 3 "$w://$h:$port/api/health" 2>/dev/null); then case $says in *'"ok":true'*"\"version\":\"$version\""*) if systemctl is-active --quiet longline.service; then up=1; break 2; fi ;; *'"ok":true'*) other=1 ;; esac; fi; done; n=$((n + 1)); sleep 1; done
  [ -z "$up" ] || rm -f "$PREFIX/.unproven"
fi

# ---- HTTPS ----
if [ -n "$domain" ]; then
  held=; if have ss; then held=$(ss -Hltnp 2>/dev/null | awk '$4 ~ /:(80|443)$/' | grep -v '"caddy"' || true); fi
  if [ -n "$held" ]; then
    say; say "Another web server already uses port 80 or 443, so it was left alone. Give it this, with your certificate:"; say "  $PREFIX/deploy/nginx.conf"
  elif { have caddy || install_ caddy; } >/dev/null 2>&1; then
    mkdir -p "$CADDY"; sed "s/bbs\.example\.org/$domain/; s/127\.0\.0\.1:8023/$(sed -n 's/^LONGLINE_HTTP=//p' "$CONF" | tail -1)/" "$PREFIX/deploy/Caddyfile" > "$CADDY/longline.caddy"; main=$CADDY/Caddyfile
    if [ ! -f "$main" ] || grep -q '/usr/share/caddy' "$main"; then [ ! -f "$main" ] || cp "$main" "$main.before-longline"; printf '# Sites on this machine.\n' > "$main"; fi # the sample page that comes with Caddy
    grep -q "^import $CADDY/longline.caddy\$" "$main" || printf '\nimport %s/longline.caddy\n' "$CADDY" >> "$main"
    caddy validate --config "$main" --adapter caddyfile >/dev/null 2>&1 || die "Caddy does not accept $main. Mend it, then run: systemctl reload caddy"
    if [ -n "$systemd" ]; then systemctl enable caddy >/dev/null 2>&1 || true; systemctl reload caddy 2>/dev/null || systemctl restart caddy; fi
  else say; say "Caddy, which handles HTTPS, could not be installed here. See https://caddyserver.com/docs/install, then run this again."; fi
  if have ufw && ufw status 2>/dev/null | grep -q '^Status: active'; then for p in 80 443; do ufw status | grep -Eq "^($p|80,443|Nginx Full|WWW Full)(/tcp)?[[:space:]]" || say "The firewall is on. Let members in with: sudo ufw allow $p/tcp"; done; fi
  getent hosts "$domain" >/dev/null 2>&1 || say "$domain does not point anywhere yet. Add an A record for it with this machine's address. HTTPS starts by itself once it does."
fi

where() { sed -n "s/^LONGLINE_$1=//p" "$CONF" | tail -1; }; tel=$(where TELNET); sec=$(where SSH)
for w in "SSH $sec" "Telnet $tel"; do what=${w%% *}; at=${w#* }; port=${at##*:}; case $at in ''|off|127.0.0.1:*|'[::1]:'*) ;; *) if have ufw && ufw status 2>/dev/null | grep -q '^Status: active' && ! ufw status | grep -Eq "^$port(/tcp)?[[:space:]]"; then say "The firewall is on. Let $what in with: sudo ufw allow $port/tcp"; fi ;; esac; done

# ---- how it went ----
say; "$BIN" check || true; say
# Without --domain, as when `longline update` runs this, the board's own web address says where it is.
url=$("$BIN" config public_url 2>/dev/null | tail -1); name=$(printf %s "$url" | sed -n 's#^https\{0,1\}://\([^/:]*\).*#\1#p'); case $name in localhost|127.*|'[::1]'|'') name=; url= ;; esac
at=$(sed -n 's/^LONGLINE_HTTP=//p' "$CONF"); if [ -n "$domain" ]; then say "Your board: https://$domain"; elif [ -n "$url" ]; then say "Your board: $url"; else say "Your board: http://$(printf %s "$at" | sed "s/^0\.0\.0\.0/$(hostname)/; s/^127\.0\.0\.1/localhost/")"; fi
[ -n "$domain" ] || case $url in https://*) domain=$name ;; esac
again="sudo $PREFIX/install.sh${domain:+ --domain $domain}"; host=${domain:-${name:-$(hostname)}}
case $sec in ''|off) say "SSH: off. Turn it on with: $again --ssh" ;; 127.0.0.1:*|'[::1]:'*) say "SSH: localhost, port ${sec##*:}, this machine only" ;; *) say "SSH: ssh -p ${sec##*:} $host. To turn it off, add --no-ssh" ;; esac
case $tel in ''|off) say "Telnet: off. Turn it on with: $again --telnet" ;; 127.0.0.1:*|'[::1]:'*) say "Telnet: localhost, port ${tel##*:}, this machine only" ;; *) say "Telnet: $host, port ${tel##*:}. It is not encrypted. To turn it off, add --no-telnet" ;; esac
if [ -n "$systemd" ]; then say "Logs: journalctl -u longline -f     Backups: $BACKUPS, every night"; [ -n "$saved" ] && say "The first one is there now." || say "The backup just now FAILED, so there is none from today. See: journalctl -u longline-backup"; else say "There is no systemd here, so start the board yourself: sudo longline start"; fi
if [ -z "$up" ]; then
  if [ -z "$restarted" ]; then why="THE BOARD COULD NOT BE RESTARTED. If one answers now, it is the one from before."; elif [ -n "$other" ]; then why="THE BOARD THAT ANSWERS IS NOT THIS VERSION."; else why="THE BOARD DOES NOT ANSWER."; fi
  say; say "Longline BBS $version is installed, but $why See why: journalctl -u longline -n 50"
  before=$(is "$OLD"); with=$(cat "$OLD/.goes-with" 2>/dev/null || true)
  if [ -n "$before" ] && [ "$before" != "$version" ] && [ -f "$with" ]; then say "To go back to $before, with the board as it was then:"; say "  sudo $OLD/install.sh"; say "  sudo longline restore $with"; say "  sudo systemctl restart longline"; fi
  exit 1
fi
