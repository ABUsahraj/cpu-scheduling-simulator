// CPU scheduling core: pure functions, used by the web page and by test.mjs.
// Time is in integer units. Ties: earlier arrival first, then lower process ID.
(function (root) {
  "use strict";

  const byArrivalThenId = (a, b) => a.arrival - b.arrival || a.id.localeCompare(b.id, undefined, { numeric: true });

  // Non-preemptive policies differ only in how the next process is picked.
  const PICKERS = {
    FCFS: (a, b) => byArrivalThenId(a, b),
    SJF: (a, b) => a.burst - b.burst || byArrivalThenId(a, b),
    PRIORITY: (a, b) => a.priority - b.priority || byArrivalThenId(a, b), // lower number = higher priority
  };

  function clone(procs) {
    return procs.map((p) => ({ id: String(p.id), arrival: +p.arrival, burst: +p.burst, priority: +(p.priority ?? 0), remaining: +p.burst }));
  }

  function validate(procs) {
    if (!procs.length) throw new Error("Add at least one process.");
    const ids = new Set();
    for (const p of procs) {
      if (!p.id) throw new Error("Every process needs an ID.");
      if (ids.has(p.id)) throw new Error(`Duplicate process ID: ${p.id}`);
      ids.add(p.id);
      for (const k of ["arrival", "burst", "priority"]) {
        if (!Number.isInteger(p[k])) throw new Error(`${p.id}: ${k} must be a whole number.`);
      }
      if (p.arrival < 0) throw new Error(`${p.id}: arrival can't be negative.`);
      if (p.burst < 1) throw new Error(`${p.id}: burst must be at least 1.`);
    }
  }

  // Gantt segments: {id, start, end}; id null means the CPU is idle.
  function push(gantt, id, start, end) {
    if (end <= start) return;
    const last = gantt[gantt.length - 1];
    if (last && last.id === id && last.end === start) last.end = end;
    else gantt.push({ id, start, end });
  }

  function nonPreemptive(ps, cmp) {
    const gantt = [];
    let t = 0; // the clock starts at 0, as in main.cpp, so a late first arrival shows as idle
    let left = ps.length;
    while (left) {
      const ready = ps.filter((p) => p.remaining > 0 && p.arrival <= t);
      if (!ready.length) {
        const next = Math.min(...ps.filter((p) => p.remaining > 0).map((p) => p.arrival));
        push(gantt, null, t, next);
        t = next;
        continue;
      }
      const p = ready.sort(cmp)[0];
      push(gantt, p.id, t, t + p.burst);
      t += p.burst;
      p.remaining = 0;
      left--;
    }
    return gantt;
  }

  function srtf(ps) {
    const gantt = [];
    let t = 0; // the clock starts at 0, as in main.cpp, so a late first arrival shows as idle
    let left = ps.length;
    while (left) {
      const ready = ps.filter((p) => p.remaining > 0 && p.arrival <= t);
      if (!ready.length) {
        const next = Math.min(...ps.filter((p) => p.remaining > 0).map((p) => p.arrival));
        push(gantt, null, t, next);
        t = next;
        continue;
      }
      const p = ready.sort((a, b) => a.remaining - b.remaining || byArrivalThenId(a, b))[0];
      push(gantt, p.id, t, t + 1);
      t += 1;
      if (--p.remaining === 0) left--;
    }
    return gantt;
  }

  // Round Robin: processes that arrive during a time slice join the queue
  // before the process that was just preempted.
  function roundRobin(ps, quantum) {
    if (!Number.isInteger(quantum) || quantum < 1) throw new Error("Time quantum must be a whole number of at least 1.");
    const gantt = [];
    const pending = [...ps].sort(byArrivalThenId);
    const queue = [];
    let t = 0;
    const admit = (upTo) => { while (pending.length && pending[0].arrival <= upTo) queue.push(pending.shift()); };
    admit(t);
    while (queue.length || pending.length) {
      if (!queue.length) {
        push(gantt, null, t, pending[0].arrival);
        t = pending[0].arrival;
        admit(t);
        continue;
      }
      const p = queue.shift();
      const run = Math.min(quantum, p.remaining);
      push(gantt, p.id, t, t + run);
      t += run;
      p.remaining -= run;
      admit(t);
      if (p.remaining > 0) queue.push(p);
    }
    return gantt;
  }

  function metrics(ps, gantt) {
    const rows = ps.map((p) => {
      const mine = gantt.filter((g) => g.id === p.id);
      const completion = mine[mine.length - 1].end;
      const turnaround = completion - p.arrival;
      return {
        id: p.id, arrival: p.arrival, burst: p.burst, priority: p.priority,
        start: mine[0].start, completion, turnaround,
        waiting: turnaround - p.burst,
        response: mine[0].start - p.arrival,
      };
    });
    const n = rows.length;
    const avg = (k) => rows.reduce((s, r) => s + r[k], 0) / n;
    const span = gantt[gantt.length - 1].end; // measured from t = 0, the same as main.cpp
    const busy = gantt.filter((g) => g.id).reduce((s, g) => s + g.end - g.start, 0);
    return {
      rows,
      avgWaiting: avg("waiting"), avgTurnaround: avg("turnaround"), avgResponse: avg("response"),
      throughput: n / span, // processes finished per time unit
      utilization: busy / span,
      makespan: span,
      switches: gantt.filter((g) => g.id).length - 1,
    };
  }

  const POLICIES = {
    FCFS: { name: "First-Come, First-Served", short: "FCFS", preemptive: false },
    SJF: { name: "Shortest-Job-First (non-preemptive)", short: "SJF", preemptive: false },
    PRIORITY: { name: "Priority (non-preemptive, lower number = higher)", short: "Priority", preemptive: false },
    RR: { name: "Round Robin", short: "RR", preemptive: true },
    SRTF: { name: "Shortest-Remaining-Time-First (extension)", short: "SRTF", preemptive: true },
  };

  function simulate(procs, policy, quantum = 2) {
    const ps = clone(procs);
    validate(ps);
    let gantt;
    if (PICKERS[policy]) gantt = nonPreemptive(ps, PICKERS[policy]);
    else if (policy === "RR") gantt = roundRobin(ps, quantum);
    else if (policy === "SRTF") gantt = srtf(ps);
    else throw new Error(`Unknown policy: ${policy}`);
    return { policy, quantum, gantt, ...metrics(clone(procs), gantt) };
  }

  // State of the machine at time t (for the animated view): who runs, who waits, who is done.
  function snapshot(procs, gantt, t) {
    const seg = gantt.find((g) => g.start <= t && t < g.end);
    const running = seg ? seg.id : null;
    const doneAt = {};
    for (const g of gantt) if (g.id) doneAt[g.id] = g.end;
    const served = {};
    for (const g of gantt) if (g.id && g.start < t) served[g.id] = (served[g.id] || 0) + Math.min(g.end, t) - g.start;
    const ready = [], done = [], future = [];
    for (const p of procs) {
      const id = String(p.id);
      const remaining = p.burst - (served[id] || 0);
      const item = { id, remaining, burst: p.burst };
      if (doneAt[id] <= t) done.push(item);
      else if (p.arrival > t) future.push(item);
      else if (id !== running) ready.push(item);
    }
    return { t, running, ready, done, future };
  }

  const api = { simulate, snapshot, POLICIES };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Scheduler = api;
})(typeof window !== "undefined" ? window : globalThis);
