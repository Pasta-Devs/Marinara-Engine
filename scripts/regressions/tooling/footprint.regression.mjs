// The footprint script's parsing and sums (#11270), from fixed process listings of each platform, so it runs the same
// on Windows, Linux and macOS.
import assert from "node:assert/strict";
import {
  parseCpuTime,
  parseFootprintJson,
  parseProcStatTicks,
  parseProcStatus,
  parsePsListing,
  parseSmapsRollupPss,
  parseWindowsProcesses,
  processTree,
  summarizeGroup,
} from "../../perf/footprint.mjs";
import { runNamedCases } from "../fixtures/named-cases.ts";

const KIB = 1024;

await runNamedCases([
  {
    name: "ps CPU times read with and without hours and days",
    run: () => {
      assert.equal(parseCpuTime("0:01.50"), 1_500);
      assert.equal(parseCpuTime("319:41.62"), 19_181_620);
      assert.equal(parseCpuTime("01:02:03"), 3_723_000);
      assert.equal(parseCpuTime("1-00:00:01"), 86_401_000);
    },
  },
  {
    name: "a macOS ps listing keeps names with spaces and parentheses",
    run: () => {
      const listing = [
        "    1     0  19680 319:41.62 /sbin/launchd",
        "  500     1 120000   0:01.50 /usr/local/bin/node",
        "  502   501  40000   0:00.25 /Applications/Chromium.app/Contents/Frameworks/Chromium Helper (Renderer).app/Contents/MacOS/Chromium Helper (Renderer)",
        "",
      ].join("\n");
      assert.deepEqual(parsePsListing(listing), [
        { pid: 1, ppid: 0, name: "launchd", rss: 19_680 * KIB, cpuMs: 19_181_620 },
        { pid: 500, ppid: 1, name: "node", rss: 120_000 * KIB, cpuMs: 1_500 },
        { pid: 502, ppid: 501, name: "Chromium Helper (Renderer)", rss: 40_000 * KIB, cpuMs: 250 },
      ]);
    },
  },
  {
    name: "Linux /proc files give the parent, resident size, CPU ticks and PSS",
    run: () => {
      const status = "Name:\tnode\nUmask:\t0022\nState:\tS (sleeping)\nPid:\t4321\nPPid:\t1\nVmRSS:\t  123456 kB\n";
      assert.deepEqual(parseProcStatus(status), { name: "node", ppid: 1, rss: 123_456 * KIB });
      assert.deepEqual(parseProcStatus("Name:\tkthreadd\nPPid:\t0\n"), { name: "kthreadd", ppid: 0, rss: 0 });
      const stat = "4321 (Web Content) x) S 1 4321 4321 0 -1 4194560 100 0 0 0 250 50 0 0 20 0 1 0 1000 0 0";
      assert.equal(parseProcStatTicks(stat), 300);
      const rollup =
        "5600-7ffd ---p 00000000 00:00 0  [rollup]\nRss:  123456 kB\nPss:   98765 kB\nPss_Anon:  80000 kB\n";
      assert.equal(parseSmapsRollupPss(rollup), 98_765 * KIB);
      assert.equal(parseSmapsRollupPss("Rss:  123456 kB\n"), null);
    },
  },
  {
    name: "Windows CIM rows give working set, private bytes and CPU, one row or many",
    run: () => {
      const row = {
        ProcessId: 40,
        ParentProcessId: 4,
        Name: "node.exe",
        WorkingSetSize: 104_857_600,
        PrivatePageCount: 52_428_800,
        KernelModeTime: 5_000_000,
        UserModeTime: 15_000_000,
      };
      const expected = {
        pid: 40,
        ppid: 4,
        name: "node.exe",
        workingSet: 104_857_600,
        privateBytes: 52_428_800,
        cpuMs: 2_000,
      };
      assert.deepEqual(parseWindowsProcesses(JSON.stringify(row)), [expected]);
      assert.deepEqual(parseWindowsProcesses(JSON.stringify([row, { ...row, ProcessId: 41 }])), [
        expected,
        { ...expected, pid: 41 },
      ]);
    },
  },
  {
    name: "footprint JSON maps each pid to its physical footprint",
    run: () => {
      const json = JSON.stringify({ processes: [{ name: "node", pid: 7, footprint: 12_093_144 }], errors: [] });
      assert.deepEqual([...parseFootprintJson(json)], [[7, 12_093_144]]);
    },
  },
  {
    name: "the tree holds the root and its descendants only, and survives a process that is its own parent",
    run: () => {
      const listing = [
        { pid: 0, ppid: 0 },
        { pid: 1, ppid: 0 },
        { pid: 12, ppid: 11 },
        { pid: 11, ppid: 10 },
        { pid: 10, ppid: 1 },
        { pid: 13, ppid: 1 },
        { pid: 14, ppid: 10 },
      ];
      assert.deepEqual(
        processTree(listing, 10).map((proc) => proc.pid),
        [10, 11, 14, 12],
      );
      assert.deepEqual(
        processTree(listing, 0).map((proc) => proc.pid),
        [0, 1, 10, 13, 11, 14, 12],
      );
      assert.deepEqual(processTree(listing, 99), []);
    },
  },
  {
    name: "a group sums each metric every process has and averages CPU over the idle period",
    run: () => {
      const ready = [
        { pid: 1, name: "a", rss: 100, footprint: 50, cpuMs: 1_000 },
        { pid: 2, name: "b", rss: 200, cpuMs: 500 },
        { pid: 4, name: "d", rss: 10, footprint: 5, cpuMs: 9_000 },
      ];
      const idle = [
        { pid: 1, name: "a", rss: 150, footprint: 60, cpuMs: 1_600 },
        // Started during the idle period: all of its CPU time counts.
        { pid: 3, name: "c", rss: 10, footprint: 5, cpuMs: 400 },
        // Less CPU time than before means another process took the pid: it started in the period, so all of it counts.
        { pid: 4, name: "e", rss: 10, footprint: 5, cpuMs: 10 },
      ];
      const group = summarizeGroup(ready, idle, 2_000);
      assert.deepEqual(group.atReady, { processes: 3, memory: { rss: 310 } });
      assert.deepEqual(group.afterIdle, { processes: 3, memory: { rss: 170, footprint: 70 } });
      assert.equal(group.idleCpuPercent, 50.5);
      assert.deepEqual(
        group.processes.map((proc) => proc.idleCpuPercent),
        [30, 20, 0.5],
      );
    },
  },
]);
