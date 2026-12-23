#!/usr/bin/env bash
# What the iPhone app's release build must hold and must not. It must hold the Engine on this phone: the core's and the
# interface's files. It must hold nothing of the checks' driver (ios/App/App/DebugDriver.swift, with CoreDriver.swift and
# InterfaceDriver.swift in ios/App/EngineCore/), no code that listens on a port, and nothing by which another app could
# call it: no address scheme, no document type. The reference, a debug build or the sources, must hold every text of the
# driver, so that a renamed string cannot let the check pass by finding nothing. With a debug build as the reference,
# check-ios-calls.mjs then reads out of both builds who starts the core. The check also compares what the release build
# imports of the functions Apple wants a reason for with the app's privacy manifest. The Mobile App and iPhone TestFlight
# workflows run it.
#
#   check-ios-release.sh <release build's App.app> <debug build's App.app, or the sources>
set -euo pipefail

release=$1
reference=("${@:2}")
fail() { echo "::error::$1"; exit 1; }

for text in MARINARA_DRIVER _killWebContentProcess "The test driver listens" /core/files-fault _webProcessIdentifier \
  /interface/open NWListener; do
  grep -r -q -a "$text" "${reference[@]}" || fail "${reference[*]} lacks '$text', so this check proves nothing"
  if grep -r -l -a "$text" "$release"; then fail "The release build holds '$text'"; fi
done
for file in core/index.html core/web-core/core-entry.js interface/files/index.html interface/headers.json; do
  [ -f "$release/$file" ] || fail "The release build lacks $file, a part of the Engine on this phone"
done
for key in CFBundleURLTypes CFBundleDocumentTypes NSUserActivityTypes; do
  if plutil -extract "$key" xml1 -o /dev/null "$release/Info.plist" > /dev/null 2>&1; then
    fail "The release build's Info.plist has $key, by which another app could call it"
  fi
done

# Apple's required-reason list, as far as a program imports functions and classes of it: the category of the reason, and
# their names.
manifest="$release/PrivacyInfo.xcprivacy"
imports=$(nm -u "$release/App")
while read -r category names; do
  used=$(grep -E -o "_($names)\$" <<< "$imports" | sort -u | tr '\n' ' ') || true
  echo "Imports of the category $category: ${used:-none}"
  if grep -q "NSPrivacyAccessedAPICategory$category<" "$manifest"; then
    [ -n "$used" ] || fail "PrivacyInfo.xcprivacy names a reason for $category, which nothing uses"
  else
    [ -z "$used" ] || fail "PrivacyInfo.xcprivacy names no reason for $category"
  fi
done << 'EOF'
UserDefaults OBJC_CLASS_\$_NSUserDefaults
FileTimestamp f?getattrlist|getattrlist(at|bulk)|[fl]?stat|fstatat|NSFile(Creation|Modification)Date|NSURL(Creation|ContentModification)DateKey
DiskSpace f?statv?fs|NSFileSystem(Free)?Size|NSURLVolume(Available|Total)Capacity.*
SystemBootTime mach_absolute_time
EOF

if [[ "${reference[0]}" == *.app ]]; then node "$(dirname "$0")/check-ios-calls.mjs" "${reference[0]}" "$release"; fi
echo "The release build holds the Engine on this phone and none of the test driver."
