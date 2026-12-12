#!/bin/bash
# Run on your admin machine. No SSH key, host or service token goes to GitHub.
set -euo pipefail
umask 077
cd "$(dirname "$0")/../.."
repo=guilherme-kenzo/daybloom
config="$HOME/.ssh/daybloom/config"
run=$(gh run list -R "$repo" -w sync-server.yml -b main -s success --limit 20 \
  --json event,databaseId --jq '[.[] | select(.event == "push" or .event == "workflow_dispatch")][0].databaseId // empty')
[[ "$run" =~ ^[0-9]+$ ]] || { echo 'No passing main build. Check GitHub Actions.' >&2; exit 1; }
sha=$(gh run view -R "$repo" "$run" --json headSha --jq .headSha)
[[ "$sha" =~ ^[0-9a-f]{40}$ ]]
if ! git merge-base --is-ancestor "$sha" HEAD || ! git diff --quiet "$sha" -- sync-server .github/workflows/sync-server.yml; then
  echo 'Local server differs from the last green main build. Check out its commit or wait for CI.' >&2
  exit 1
fi
echo "Using tested revision $sha from https://github.com/$repo/actions/runs/$run"
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
gh run download -R "$repo" "$run" -n daybloom-sync-linux-x86_64 -D "$stage"
for item in daybloom-sync ARCH SHA256SUMS; do
  [[ -s "$stage/$item" && ! -L "$stage/$item" ]]
done
cp sync-server/{install.sh,daybloom-sync.service,ops/apply.sh} "$stage/"
cd "$stage"
[[ "$(cat ARCH)" == x86_64 ]]
[[ $(wc -l < SHA256SUMS) -eq 1 ]] && grep -Eq '^[0-9a-f]{64}  daybloom-sync$' SHA256SUMS || exit 1
shasum -a 256 -c SHA256SUMS
chmod 0755 daybloom-sync
if [[ "${1:-}" == --verify-only ]]; then exit 0; fi
[[ $# == 0 && -f "$config" ]] || { echo 'Expected ~/.ssh/daybloom/config or --verify-only.' >&2; exit 1; }
COPYFILE_DISABLE=1 tar --format=ustar -cf - ARCH SHA256SUMS daybloom-sync install.sh daybloom-sync.service apply.sh |
  ssh -F "$config" -o BatchMode=yes -o StrictHostKeyChecking=yes -T daybloom-admin '
    set -eu
    umask 077
    stage=$(mktemp -d)
    trap "rm -rf -- \"$stage\"" EXIT
    cd "$stage"
    tar -xf -
    ./apply.sh
  '
echo "Deployed $sha"
