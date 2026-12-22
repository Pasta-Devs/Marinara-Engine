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

echo "::group::Where sharp's calls bind under Electron's Node (LD_DEBUG=bindings)"
ldd "$APP/marinara-engine" | grep -E "glib|gobject"
for mode in node electron deepbind; do
  case $mode in
    node) LD_DEBUG=bindings node -e "require('$SR/node_modules/sharp')" > "$T/b" 2>&1 ;;
    electron) LD_DEBUG=bindings ELECTRON_RUN_AS_NODE=1 "$E" -e "require('$SR/node_modules/sharp')" > "$T/b" 2>&1 ;;
    deepbind) LD_DEBUG=bindings ELECTRON_RUN_AS_NODE=1 DEEPBIND_FROM=$SR "$E" -r "$D/deepbind.cjs" -e "require('$SR/node_modules/sharp')" > "$T/b" 2>&1 ;;
  esac
  echo "== $mode (exit $?)"
  echo "   GLib calls of sharp.node and libvips-cpp bound to the system GLib: $(grep -cE "binding file [^ ]*(sharp-linux-x64-0.35.5.node|libvips-cpp)[^ ]* \[0\] to [^ ]*lib(glib|gobject|gio)-2.0" "$T/b"), to libvips-cpp's own: $(grep -cE "binding file [^ ]*(sharp-linux-x64-0.35.5.node|libvips-cpp)[^ ]* \[0\] to [^ ]*libvips-cpp[^ ]* \[0\]: normal symbol .g_" "$T/b")"
  grep -E "binding file [^ ]*sharp-linux-x64-0.35.5.node [^ ]* to .*symbol .(g_object_unref|malloc|free|_Znwm)." "$T/b" | sed -E "s/^ *[0-9]+: *binding file [^ ]*\/([^/ ]+) \[0\] to ([^ ]+) \[0\]: normal symbol .([^']+).*/   \1 -> \2: \3/" | sort -u
done
echo "::endgroup::"

echo "::group::Crashes: the Engine's image work in a fresh process, 3 tries each"
for c in "node $SR native" "electron $SR native" "deepbind $SR native-deepbind" "electron $WR wasm" "node $WR wasm"; do
  set -- $c
  codes=""
  for i in 1 2 3; do
    case $1 in
      node) node "$D/stress.cjs" "$2" "$T/pictures" all par 1 > "$T/out" 2>&1 ;;
      electron) ELECTRON_RUN_AS_NODE=1 "$APP/marinara-engine" "$D/stress.cjs" "$2" "$T/pictures" all par 1 > "$T/out" 2>&1 ;;
      deepbind) ELECTRON_RUN_AS_NODE=1 DEEPBIND_FROM=$2 "$E" -r "$D/deepbind.cjs" "$D/stress.cjs" "$2" "$T/pictures" all par 1 > "$T/out" 2>&1 ;;
    esac
    codes="$codes $?"
  done
  echo "$1 $3: exit codes$codes; last line: $(grep -vE '^\(|^$' "$T/out" | tail -1)"
done
echo "::endgroup::"

echo "::group::Loading sharp alone"
node --expose-gc "$D/load.cjs" "$SR"
node --expose-gc "$D/load.cjs" "$WR"
ELECTRON_RUN_AS_NODE=1 "$APP/marinara-engine" --expose-gc "$D/load.cjs" "$WR"
echo "::endgroup::"

echo "::group::The server's image work (bench.mjs)"
echo "| Server | Work | Time | | Server's memory (RSS) |"
echo "| --- | --- | --- | --- | --- |"
BENCH_OUT=$T/made-wasm-electron node "$D/bench.mjs" "$APP/marinara-engine" "$R" "$T/pictures" "WebAssembly, app's Node"
BENCH_OUT=$T/made-wasm-node node "$D/bench.mjs" "$(command -v node)" "$R" "$T/pictures" "WebAssembly, plain Node"
BENCH_OUT=$T/made-native-node node "$D/bench.mjs" "$(command -v node)" "$NR" "$T/pictures" "native, plain Node"
BENCH_OUT=$T/made-wasm-electron-2 node "$D/bench.mjs" "$APP/marinara-engine" "$R" "$T/pictures" "WebAssembly, app's Node, again"
BENCH_OUT=$T/made-native-node-2 node "$D/bench.mjs" "$(command -v node)" "$NR" "$T/pictures" "native, plain Node, again"
echo "-- native in the app's Node (the bug):"
node "$D/bench.mjs" "$NATIVE/marinara-engine" "$NR" "$T/pictures" "native, app's Node" | head -3
echo "::endgroup::"

echo "::group::Pictures made by each build"
node "$D/compare.cjs" "$PWD/packages/server" "$T/made-native-node" "$T/made-wasm-electron"
echo "-- the WebAssembly build on plain Node against the app's Node:"
node "$D/compare.cjs" "$PWD/packages/server" "$T/made-wasm-node" "$T/made-wasm-electron"
echo "::endgroup::"

echo "::group::Break on purpose: the packaged smoke test on a copy of the app with sharp's native build back"
xvfb-run --auto-servernum node desktop/smoke.mjs --packaged "$NATIVE/marinara-engine" > "$T/broken" 2>&1
echo "smoke test exit code: $? (must not be 0)"
grep -E "^\[native\]|^\[smoke\]|AssertionError|exit code" "$T/broken" | head -40
echo "::endgroup::"
du -sh "$WR/node_modules/@img"/* "$SR/node_modules/@img"/*
