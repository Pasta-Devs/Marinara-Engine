#!/usr/bin/env bash
# The UI tests' driver (ios/App/App/DebugDriver.swift) is compiled into debug builds only. This fails when the release
# build holds any of its text. The reference, a debug build or the driver's source, must hold every text, so that a
# renamed string cannot let the check pass by finding nothing. The Mobile App and iPhone TestFlight workflows run it.
#
#   check-ios-release.sh <release build's App.app> <debug build's App.app or DebugDriver.swift>
set -euo pipefail

release=$1
reference=$2
for text in MARINARA_DRIVER_PORT _killWebContentProcess "The test driver listens"; do
  grep -r -q -a "$text" "$reference" || { echo "::error::$reference lacks '$text', so this check proves nothing"; exit 1; }
  if grep -r -l -a "$text" "$release"; then echo "::error::The release build holds '$text'"; exit 1; fi
done
echo "The release build holds none of the test driver's text."
