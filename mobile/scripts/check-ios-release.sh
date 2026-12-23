#!/usr/bin/env bash
# The checks' driver (ios/App/App/DebugDriver.swift, and CoreDriver.swift in ios/App/EngineCore/) is compiled into debug
# builds only. This fails when the release build holds any of its text. The reference, a debug build or the driver's
# sources, must hold every text, so that a renamed string cannot let the check pass by finding nothing. The Mobile App
# and iPhone TestFlight workflows run it.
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
