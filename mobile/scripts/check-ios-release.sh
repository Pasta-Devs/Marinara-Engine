#!/usr/bin/env bash
# What only a debug build holds: the checks' driver (ios/App/App/DebugDriver.swift, with CoreDriver.swift and
# InterfaceDriver.swift in ios/App/EngineCore/), and the Engine on this phone (LocalEngine.swift there), which starts the
# core and opens its relay, with the core's and the interface's files. This fails when the release build holds any of
# their text or files, so nothing in it can start the core. The reference, a debug build or the sources, must hold every
# text, so that a renamed string cannot let the check pass by finding nothing; a debug build must have the files too. The
# Mobile App and iPhone TestFlight workflows run it.
#
#   check-ios-release.sh <release build's App.app> <debug build's App.app, or the sources>
set -euo pipefail

release=$1
reference=("${@:2}")
for text in MARINARA_DRIVER_PORT _killWebContentProcess "The test driver listens" /core/files-fault _webProcessIdentifier \
  /interface/open "The Engine on this phone starts"; do
  grep -r -q -a "$text" "${reference[@]}" || { echo "::error::${reference[*]} lacks '$text', so this check proves nothing"; exit 1; }
  if grep -r -l -a "$text" "$release"; then echo "::error::The release build holds '$text'"; exit 1; fi
done
for file in core/index.html core/web-core/core-entry.js interface/files/index.html; do
  if [[ "${reference[0]}" == *.app && ! -f "${reference[0]}/$file" ]]; then
    echo "::error::${reference[0]} lacks $file, so this check proves nothing"; exit 1
  fi
  if [ -e "$release/${file%%/*}" ]; then echo "::error::The release build holds ${file%%/*}/"; exit 1; fi
done
echo "The release build holds none of the test driver, of the Engine on this phone and of its files."
