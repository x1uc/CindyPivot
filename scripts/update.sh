#!/usr/bin/env bash
set -euo pipefail

cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."
export PATH="$HOME/.local/share/fnm/aliases/default/bin:$PATH"

exec 9>"${XDG_RUNTIME_DIR:-/run/user/$(id -u)}/cindypivot-update.lock"
if ! flock -n 9; then
  echo 'CindyPivot 更新正在进行中。' >&2
  exit 1
fi

git pull --ff-only
"$HOME/.bun/bin/bun" install --frozen-lockfile
npm run build
systemctl --user restart cindypivot.service

curl --noproxy '*' --fail --silent --show-error --retry 5 --retry-all-errors \
  --retry-delay 1 --max-time 5 --output /dev/null \
  --write-out 'Feed HTTP %{http_code}\n' http://127.0.0.1:3000/tools/feed
systemctl --user is-active cindypivot.service
