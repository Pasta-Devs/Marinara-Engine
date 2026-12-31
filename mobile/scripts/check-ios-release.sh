#!/usr/bin/env bash
# What the iPhone app's release build must hold and must not. It must hold the Engine on this phone: the core's and the
# interface's files. It must hold nothing of the checks' driver (ios/App/App/DebugDriver.swift, with CoreDriver.swift and
# InterfaceDriver.swift in ios/App/EngineCore/), no code that listens on a port, and nothing by which another app could
# call it: no address scheme, no document type. In the background it may finish a reply and do nothing else: one permitted
# task and no background mode. The reference, a debug build or the sources, must hold every text of the
# driver, so that a renamed string cannot let the check pass by finding nothing. With a debug build as the reference,
# check-ios-calls.mjs then reads out of both builds who starts the core. The check also compares what the release build
# imports of the functions Apple wants a reason for with the app's privacy manifest. And the app must carry its
# third-party notices (mobile/build-notices.mjs), with an entry for Capacitor and for every npm package that the core,
# the interface or the connect screen in it holds. The Mobile App and iPhone TestFlight workflows run it.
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
for file in core/index.html core/web-core/{core-entry.js,modules.json,shipped/docs/INSTALLATION.md} interface/{files/index.html,headers.json,modules.json}; do
  [ -f "$release/$file" ] || fail "The release build lacks $file, a part of the Engine on this phone"
done
for guide in android-app android-termux ios-pwa; do
  if [ -e "$release/core/web-core/shipped/docs/installation/$guide.md" ]; then
    fail "The release build has the guide $guide.md, which build-ios-core.mjs leaves out with --iphone"
  fi
done
[ -f "$release/public/qr-decoder.js" ] || fail "The release build lacks public/qr-decoder.js, which the connect screen scans with"
for key in CFBundleURLTypes CFBundleDocumentTypes NSUserActivityTypes; do
  if plutil -extract "$key" xml1 -o /dev/null "$release/Info.plist" > /dev/null 2>&1; then
    fail "The release build's Info.plist has $key, by which another app could call it"
  fi
done
# The one task the app asks iOS for (ios/App/App/BackgroundWork.swift). iOS refuses it when the two names differ.
task=net.marinaraengine.app.reply
permitted=$(plutil -extract BGTaskSchedulerPermittedIdentifiers json -o - "$release/Info.plist" 2> /dev/null) || permitted=nothing
[ "$permitted" = "[\"$task\"]" ] || fail "The release build's Info.plist permits $permitted in the background and not $task alone"
grep -q -a "$task" "$release/App" || fail "The release build never asks for $task, which its Info.plist permits"
if plutil -extract UIBackgroundModes xml1 -o /dev/null "$release/Info.plist" > /dev/null 2>&1; then
  fail "The release build's Info.plist has UIBackgroundModes, and the app uses no background mode"
fi

notices=$release/public/third-party-notices.txt
[ -s "$notices" ] || fail "The release build has no third-party notices (public/third-party-notices.txt)"
# An entry's first line, under a line of 72 "=", is its name and version.
entries=$(awk '/^=+$/ && length == 72 { getline; sub(/ [^ ]*$/, ""); print }' "$notices")
packages=@capacitor/ios
# Each list names the files of its bundle, those of a package by their path in node_modules, or the package's folder.
for list in core/web-core/modules.json interface/modules.json public/qr-decoder-modules.json; do
  held=$(sed -n -E 's#.*node_modules/((@[^/]+/)?[^/"]+).*#\1#p' "$release/$list" | sort -u)
  [ -n "$held" ] || fail "The release build's $list names no package, so this check proves nothing"
  packages+=$'\n'$held
done
while IFS= read -r package; do
  grep -F -x -q -- "$package" <<< "$entries" || fail "The third-party notices have no entry for $package"
done <<< "$packages"
# iOS encrypts for the app (SecretsPlugin.swift). @noble/hashes, which is in the bundle, only hashes.
if ciphers=$(grep -E -x '@noble/ciphers|@stablelib/.*|aes-js|asmcrypto.js|crypto-js|libsodium.*|node-forge|openpgp|sjcl|tweetnacl' <<< "$packages"); then
  fail "The release build holds code that encrypts, beside iOS's own: $ciphers"
fi
echo "The release build carries its third-party notices ($(grep -c . <<< "$entries") entries)."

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
