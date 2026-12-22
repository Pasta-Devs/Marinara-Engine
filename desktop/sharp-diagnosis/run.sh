#!/usr/bin/env bash
# Temporary (#11346), removed before the pull request is ready. On the packaged Linux app (built by the workflow):
# where sharp's GLib and allocator calls bind under Electron's Node, with and without RTLD_DEEPBIND; which builds crash;
# what loading sharp costs; the server's image work timed with each build; the pictures each build makes; and the
# packaged smoke test on a copy of the app with sharp's native build put back, which must fail.
set -u
D=$(cd "$(dirname "$0")" && pwd)
E=$PWD/desktop/node_modules/electron/dist/electron
V=$PWD/.pnpm
APP=$RUNNER_TEMP/app/linux-unpacked
R=$APP/resources
NATIVE=$RUNNER_TEMP/app-native
T=$RUNNER_TEMP/sharp-diagnosis
rm -rf "$T" "$NATIVE"; mkdir -p "$T"
cp -a "$APP" "$NATIVE"
for p in sharp-linux-x64 sharp-libvips-linux-x64; do
  cp -RL "$(ls -d "$V"/@img+$p@* | tail -1)/node_modules/@img/$p" "$NATIVE/resources/packages/server/node_modules/@img/"
done
NR=$NATIVE/resources
SR=$NR/packages/server
WR=$R/packages/server
ls "$WR/node_modules/@img"
node "$D/gen.cjs" "$PWD/packages/server" "$T/pictures"

# Bindings, crashes, loading and the server's timings ran in 51097758124; this run adds the pictures and the break.
echo "::group::The Engine's sharp operations on each build, and the pictures they make"
node "$D/features.cjs" "$SR" "$T/made/native-node"
ELECTRON_RUN_AS_NODE=1 timeout 600 "$APP/marinara-engine" "$D/features.cjs" "$WR" "$T/made/wasm-electron"
echo "-- native (plain Node) against WebAssembly (the app's Node):"
node "$D/compare.cjs" "$PWD/packages/server" "$T/made/native-node" "$T/made/wasm-electron"
echo "::endgroup::"

echo "::group::Break on purpose: the packaged smoke test on a copy of the app with sharp's native build back"
timeout 900 xvfb-run --auto-servernum node desktop/smoke.mjs --packaged "$NATIVE/marinara-engine" > "$T/broken" 2>&1
echo "smoke test exit code: $? (must not be 0)"
grep -E "^\[native\]|^\[smoke\]|AssertionError|exit code" "$T/broken" | head -40
echo "::endgroup::"
du -sh "$WR/node_modules/@img"/* "$SR/node_modules/@img"/*
