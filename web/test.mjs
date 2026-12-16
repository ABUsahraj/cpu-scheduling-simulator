// Checks the scheduler against the worked examples in Silberschatz, ch. 6. Run: node test.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { simulate, snapshot } = createRequire(import.meta.url)("./scheduler.js");

const P = (id, arrival, burst, priority = 0) => ({ id, arrival, burst, priority });
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);

// FCFS: 24, 3, 3 -> average waiting 17
close(simulate([P("P1", 0, 24), P("P2", 0, 3), P("P3", 0, 3)], "FCFS").avgWaiting, 17);

// SJF: 6, 8, 7, 3 -> average waiting 7
close(simulate([P("P1", 0, 6), P("P2", 0, 8), P("P3", 0, 7), P("P4", 0, 3)], "SJF").avgWaiting, 7);

// Priority: average waiting 8.2
close(simulate([P("P1", 0, 10, 3), P("P2", 0, 1, 1), P("P3", 0, 2, 4), P("P4", 0, 1, 5), P("P5", 0, 5, 2)], "PRIORITY").avgWaiting, 8.2);

// RR q=4: 24, 3, 3 -> average waiting 17/3
const rr = simulate([P("P1", 0, 24), P("P2", 0, 3), P("P3", 0, 3)], "RR", 4);
close(rr.avgWaiting, 17 / 3);
assert.deepEqual(rr.gantt.map((g) => g.id), ["P1", "P2", "P3", "P1"]);

// SRTF: arrivals 0..3, bursts 8,4,9,5 -> average waiting 6.5
close(simulate([P("P1", 0, 8), P("P2", 1, 4), P("P3", 2, 9), P("P4", 3, 5)], "SRTF").avgWaiting, 6.5);

// Idle gap: CPU idles from 2 to 5, utilization 4/7
const idle = simulate([P("A", 0, 2), P("B", 5, 2)], "FCFS");
assert.deepEqual(idle.gantt, [{ id: "A", start: 0, end: 2 }, { id: null, start: 2, end: 5 }, { id: "B", start: 5, end: 7 }]);
close(idle.utilization, 4 / 7);

// Tie: same arrival and burst -> lower ID first
assert.equal(simulate([P("P2", 0, 3), P("P1", 0, 3)], "SJF").gantt[0].id, "P1");

// Snapshot at t=1 of the RR run: P1 on the CPU, P2 and P3 waiting
const s = snapshot([P("P1", 0, 24), P("P2", 0, 3), P("P3", 0, 3)], rr.gantt, 1);
assert.equal(s.running, "P1");
assert.deepEqual(s.ready.map((r) => r.id), ["P2", "P3"]);

assert.throws(() => simulate([P("A", 0, 0)], "FCFS"), /burst/);

// The web version must give the same numbers as the C++ program (main.cpp) on the four workloads.
import { readFileSync } from "node:fs";
const NAMES = { FCFS: "FCFS", SJF: "SJF", Priority: "PRIORITY", "Round Robin": "RR" };
let compared = 0;
for (const i of [1, 2, 3, 4]) {
  const nums = readFileSync(new URL(`../input${i}.txt`, import.meta.url), "utf8").trim().split(/\s+/).map(Number);
  const n = nums[0];
  const procs = Array.from({ length: n }, (_, k) => P(`P${k + 1}`, nums[1 + 3 * k], nums[2 + 3 * k], nums[3 + 3 * k]));
  const quantum = nums[1 + 3 * n];
  const out = readFileSync(new URL(`../out${i}.txt`, import.meta.url), "utf8");
  for (const block of out.split(/=+ (.+?) =+/).slice(1).reduce((a, x, k, arr) => (k % 2 ? a : [...a, [x, arr[k + 1]]]), [])) {
    const [title, body] = block;
    const r = simulate(procs, NAMES[title.trim()], quantum);
    const num = (label) => +body.match(new RegExp(label + ":\\s*([\\d.]+)"))[1];
    const fix = (x) => +x.toFixed(2);
    compared++;
    assert.equal(fix(r.avgWaiting), num("Average Waiting Time"), `input${i} ${title} waiting`);
    assert.equal(fix(r.avgTurnaround), num("Average Turnaround Time"), `input${i} ${title} turnaround`);
    assert.equal(fix(r.avgResponse), num("Average Response Time"), `input${i} ${title} response`);
    assert.equal(fix(r.throughput), num("Throughput"), `input${i} ${title} throughput`);
    assert.equal(fix(r.utilization * 100), num("CPU Utilization"), `input${i} ${title} utilization`);
  }
}
assert.equal(compared, 16, "all 4 workloads x 4 policies compared with main.cpp");
console.log("all scheduler checks passed");
