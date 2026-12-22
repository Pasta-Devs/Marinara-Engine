#!/usr/bin/env bash
# Temporary (#11346), removed before the pull request is ready: where sharp crashes under Electron's Node on Linux,
# what the dynamic linker binds sharp's GLib calls to, and whether sharp's WebAssembly build runs there.
set -u
D=$(cd "$(dirname "$0")" && pwd)
E=$PWD/desktop/node_modules/electron/dist/electron
V=$PWD/.pnpm
T=${RUNNER_TEMP:-/tmp}/sharp-diagnosis
rm -rf "$T"; mkdir -p "$T"
tree() { # $1 folder, $2 native|wasm
  local M=$1/node_modules; mkdir -p "$M/@img" "$M/@emnapi"
  cp -RL "$(ls -d "$V"/sharp@0.35.5* | head -1)/node_modules/sharp" "$M/"
  cp -RL "$(ls -d "$V"/detect-libc@* | tail -1)/node_modules/detect-libc" "$M/"
  cp -RL "$(ls -d "$V"/semver@7* | tail -1)/node_modules/semver" "$M/"
  cp -RL "$(ls -d "$V"/@img+colour@* | tail -1)/node_modules/@img/colour" "$M/@img/"
  cp -RL "$(ls -d "$V"/@img+sharp-wasm32@* | tail -1)/node_modules/@img/sharp-wasm32" "$M/@img/"
  cp -RL "$(ls -d "$V"/@emnapi+runtime@* | tail -1)/node_modules/@emnapi/runtime" "$M/@emnapi/"
  if [ "$2" = native ]; then
    cp -RL "$(ls -d "$V"/@img+sharp-linux-x64@* | tail -1)/node_modules/@img/sharp-linux-x64" "$M/@img/"
    cp -RL "$(ls -d "$V"/@img+sharp-libvips-linux-x64@* | tail -1)/node_modules/@img/sharp-libvips-linux-x64" "$M/@img/"
  fi
}
tree "$T/native" native
tree "$T/wasm" wasm
node "$D/gen.cjs" "$T/native" "$T/pictures"
echo "::group::Electron's GLib, and where sharp's GLib calls bind"
ldd "$E" | grep -E "glib|gobject|gio" ; node --version; ELECTRON_RUN_AS_NODE=1 "$E" -p process.versions.node
for rt in node electron; do
  if [ $rt = node ]; then LD_DEBUG=bindings node "$D/probe.cjs" "$T/native" > "$T/b" 2>&1
  else LD_DEBUG=bindings ELECTRON_RUN_AS_NODE=1 "$E" "$D/probe.cjs" "$T/native" > "$T/b" 2>&1; fi
  echo "== $rt: sharp.node and libvips-cpp symbols bound to the system GLib:"
  grep -E "binding file .*(sharp-linux-x64-0.35.5.node|libvips-cpp)[^ ]* \[0\] to /lib.*lib(glib|gobject|gio)-2.0" "$T/b" | sed -E "s/.*binding file .*\/([^/ ]+) \[0\] to .*\/([^/ ]+) \[0\]: normal symbol .([^']+)./\1 -> \2: \3/" | sort | uniq
  echo "   ... bound inside libvips-cpp: $(grep -cE "binding file .*(sharp-linux-x64-0.35.5.node|libvips-cpp)[^ ]* \[0\] to .*libvips-cpp.*symbol .g_" "$T/b")"
done
echo "::endgroup::"
N=${N:-6}
first_crash=""
for case in "node native" "electron native" "electron wasm"; do
  set -- $case
  for op in meta thumb png all; do
    for mode in seq par; do
      codes=""; crit=0
      for i in $(seq 1 $N); do
        if [ "$1" = node ]; then /usr/bin/time -f "maxrss %M KiB" node "$D/stress.cjs" "$T/$2" "$T/pictures" $op $mode 2 > "$T/out" 2>&1; c=$?
        else ELECTRON_RUN_AS_NODE=1 /usr/bin/time -f "maxrss %M KiB" "$E" "$D/stress.cjs" "$T/$2" "$T/pictures" $op $mode 2 > "$T/out" 2>&1; c=$?; fi
        codes="$codes $c"; crit=$(( crit + $(grep -c CRITICAL "$T/out") ))
        if [ $c -ne 0 ] && [ -z "$first_crash" ]; then first_crash="$2 $op $mode"; cp "$T/out" "$T/first-crash.out"; fi
      done
      echo "$1 $2 $op $mode: exit codes$codes; GLib criticals $crit; last: $(grep -E '^done|^FAIL' "$T/out" | tail -1); $(grep maxrss "$T/out" | tail -1)"
    done
  done
done
if [ -n "$first_crash" ]; then
  echo "::group::First crash: $first_crash"
  tail -30 "$T/first-crash.out"
  echo "::endgroup::"
  set -- $first_crash
  echo "::group::Backtrace (gdb), electron $first_crash, up to 10 tries"
  for i in $(seq 1 10); do
    ELECTRON_RUN_AS_NODE=1 gdb -q -batch -ex "set pagination off" -ex "handle SIGUSR1 SIGUSR2 SIGPIPE nostop noprint" -ex run -ex "bt 40" -ex "info threads" --args "$E" "$D/stress.cjs" "$T/$1" "$T/pictures" $2 $3 2 > "$T/gdb" 2>&1
    if grep -q "SIGSEGV\|SIGABRT\|SIGBUS" "$T/gdb"; then grep -v "CRITICAL\|^$\|New Thread\|exited" "$T/gdb" | tail -80; break; fi
    echo "try $i: no crash"
  done
  echo "::endgroup::"
fi
