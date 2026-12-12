#!/bin/sh
# Run after building both static Linux targets.
set -eu
cd "$(dirname "$0")"
version=$(awk -F '"' '/^version = / {print $2; exit}' Cargo.toml)
output="../releases/$version"
mkdir -p "$output"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
for arch in aarch64 x86_64; do
  name="daybloom-sync-$version-linux-$arch"
  dir="$work/$name"
  mkdir "$dir"
  cp "target/$arch-unknown-linux-musl/release/daybloom-sync" "$dir/daybloom-sync"
  cp install.sh daybloom-sync.service README.md "$dir"
  echo "$arch" > "$dir/ARCH"
  COPYFILE_DISABLE=1 tar -C "$work" -czf "$output/$name.tar.gz" "$name"
done
cd "$output"
if command -v sha256sum >/dev/null; then
  sha256sum daybloom-sync-*.tar.gz > SHA256SUMS
else
  shasum -a 256 daybloom-sync-*.tar.gz > SHA256SUMS
fi
cat SHA256SUMS
