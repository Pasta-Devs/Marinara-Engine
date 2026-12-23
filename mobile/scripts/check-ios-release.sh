#!/usr/bin/env bash
# The checks' driver (ios/App/App/DebugDriver.swift, and CoreDriver.swift in ios/App/EngineCore/) is compiled into debug
# builds only. This fails when the release build holds any of its text. The reference, a debug build or the driver's
# sources, must hold every text, so that a renamed string cannot let the check pass by finding nothing. The Mobile App
# and iPhone TestFlight workflows run it.
# It also fails when the app's third-party notices (mobile/build-notices.mjs) are missing, empty, or without an entry for
# Capacitor or for a package that the core's bundle in the app holds.
#
#   check-ios-release.sh <release build's App.app> <debug build's App.app, or the driver's sources>
set -euo pipefail

release=$1
reference=("${@:2}")
for text in MARINARA_DRIVER_PORT _killWebContentProcess "The test driver listens" /core/files-fault _webProcessIdentifier; do
  grep -r -q -a "$text" "${reference[@]}" || { echo "::error::${reference[*]} lacks '$text', so this check proves nothing"; exit 1; }
  if grep -r -l -a "$text" "$release"; then echo "::error::The release build holds '$text'"; exit 1; fi
done
echo "The release build holds none of the test driver's text."

notices=$release/public/third-party-notices.txt
[ -s "$notices" ] || { echo "::error::The release build has no third-party notices (public/third-party-notices.txt)"; exit 1; }
# An entry's first line, under a line of 72 "=", is its name and version.
entries=$(awk '/^=+$/ && length == 72 { getline; sub(/ [^ ]*$/, ""); print }' "$notices")
packages=@capacitor/ios
core=$release/core/web-core
if [ -e "$core/core-entry.js" ]; then
  packages+=$'\n'$(sed -n -E 's#.*node_modules/(@[^/]+/[^/]+|[^@/]+)/.*#\1#p' "$core/modules.json" | sort -u)
fi
while IFS= read -r package; do
  grep -F -x -q -- "$package" <<<"$entries" || { echo "::error::The third-party notices have no entry for $package"; exit 1; }
done <<<"$packages"
echo "The release build carries its third-party notices ($(grep -c . <<<"$entries") entries)."
