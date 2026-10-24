#!/usr/bin/env bash
set -Eeuo pipefail

# Install this file as root-owned /usr/local/sbin/blackfedora-update.
# Run manually with sudo or through blackfedora-update.timer.
[[ $EUID -eq 0 ]] || { echo 'Run with sudo.' >&2; exit 1; }
export PATH=/usr/sbin:/usr/bin:/sbin:/bin
export GIT_TERMINAL_PROMPT=0
umask 077

base=/opt/blackfedora
state=/var/lib/blackfedora
branch=master
repo="$base/repo"
db="$state/blackfedora.sqlite"
exec 9>/run/lock/blackfedora-update.lock
flock -n 9 || exit 0

as_app() { runuser -u blackfedora -- "$@"; }
as_app git -C "$repo" fetch --depth=1 origin "$branch"
revision=$(as_app git -C "$repo" rev-parse --verify 'FETCH_HEAD^{commit}')
previous=$(readlink -f "$base/current" || true)
if [[ -n "$previous" && -f "$previous/.revision" ]] && [[ $(cat "$previous/.revision") == "$revision" ]]; then
  echo "Already deployed: $revision"
  exit 0
fi

release="$base/releases/$(date -u +%Y%m%dT%H%M%SZ)-$revision"
install -d -o blackfedora -g blackfedora -m 0750 "$release"
as_app git -C "$repo" archive "$revision" | as_app tar -x -C "$release"
(
  cd "$release"
  if [[ ! -s package-lock.json ]]; then
    echo "Deployment requires package-lock.json committed to GitHub branch '$branch'. Run npm install locally, commit package.json and package-lock.json together, and push." >&2
    exit 1
  fi
  # Tests must not inherit production cookie settings or live credentials.
  as_app env NODE_ENV=test npm ci --include=dev
  as_app env NODE_ENV=test npm run typecheck
  as_app env NODE_ENV=test npm run build:client
  as_app env NODE_ENV=test npm test
  as_app ln -s "$state/.env" .env
  # Validate the real production configuration before stopping the running app.
  as_app env NODE_ENV=production node --import=tsx --input-type=module -e \
    "process.loadEnvFile('.env'); const { loadConfig } = await import('./server/src/config.ts'); loadConfig();"
)
printf '%s\n' "$revision" > "$release/.revision"

switch_to() {
  ln -sfnT "$1" "$base/current.next"
  mv -Tf "$base/current.next" "$base/current"
}
rollback() {
  status=$?
  trap - ERR
  echo "Deployment failed; reverting code to ${previous:-no previous release}." >&2
  systemctl stop blackfedora.service || true
  if [[ -n "$previous" && -d "$previous" ]]; then
    switch_to "$previous"
    systemctl start blackfedora.service || true
  else
    rm -f "$base/current"
  fi
  exit "$status"
}
trap rollback ERR

systemctl stop blackfedora.service
if [[ -f "$db" ]]; then
  backup="$state/backups/$(date -u +%Y%m%dT%H%M%SZ)-before-$revision.sqlite"
  as_app sqlite3 "$db" ".backup '$backup'"
fi
switch_to "$release"
systemctl start blackfedora.service
curl --fail --silent --show-error --retry 15 --retry-connrefused \
  --retry-delay 1 --retry-max-time 45 --max-time 3 http://127.0.0.1:8788/api/health
curl --fail --silent --show-error --max-time 10 \
  -A 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36' \
  -H 'Accept: */*' http://127.0.0.1:8788/shared/index.js >/dev/null
trap - ERR
echo "Deployed: $revision"
