// Page logic: reads the process table, runs Scheduler.simulate, and animates the result.
(function () {
  "use strict";
  const { simulate, snapshot, POLICIES } = window.Scheduler;
  const $ = (id) => document.getElementById(id);

  // The four workloads of the C++ version (input1.txt to input4.txt), as [arrival, burst, priority].
  const PRESETS = [
    { name: "Idle gap", quantum: 4, note: "Different arrival times, with a period where the CPU has nothing to run.",
      rows: [[0, 5, 2], [1, 3, 1], [10, 2, 3]] },
    { name: "Arrive together", quantum: 3, note: "Everyone arrives at t = 0 with a mix of short and long bursts. Watch SJF pull the short jobs forward.",
      rows: [[0, 8, 2], [0, 2, 4], [0, 4, 1], [0, 1, 3]] },
    { name: "Priority tie", quantum: 3, note: "Different priorities, and P2 and P3 share priority 1, so the tie rule decides.",
      rows: [[0, 4, 3], [0, 6, 1], [0, 2, 1], [2, 3, 2]] },
    { name: "Starvation", quantum: 2, note: "P1 has the lowest priority while higher-priority work keeps arriving. Compare P1's wait under Priority and under Round Robin.",
      rows: [[0, 2, 5], [0, 2, 1], [2, 2, 1], [4, 2, 1], [6, 2, 1], [8, 2, 1]] },
  ];
  const POLICY_NOTES = {
    FCFS: "Runs processes in the order they arrive. Simple and fair in order, but one long job makes everyone behind it wait (convoy effect).",
    SJF: "Picks the shortest burst among the processes that have arrived, and lets it finish. Lowest average waiting time when all jobs are known, but long jobs can be pushed back.",
    PRIORITY: "Picks the highest priority (smallest number) and lets it finish. Good for urgent work; low-priority jobs risk starvation.",
    RR: "Each process gets at most one quantum, then goes to the back of the queue. Best response time; too small a quantum means many context switches.",
    SRTF: "Preemptive SJF: a newly arrived shorter job takes the CPU at once. Extension beyond the four required policies.",
  };
  // Light tints so dark text stays readable on every process colour.
  const COLORS = ["#8db8ff", "#ffb877", "#7fd6ae", "#c3a8f5", "#f5a3c7", "#f2d46b", "#7fd3e0", "#f29d94", "#bfd67e", "#aebbd3"];
  const color = (id) => COLORS[(parseInt(String(id).replace(/\D/g, ""), 10) - 1 + COLORS.length) % COLORS.length] || COLORS[0];

  const state = { policy: "FCFS", result: null, procs: [], t: 0, timer: null };

  // ---------- process table ----------
  function addRow(arrival = 0, burst = 1, priority = 1) {
    const tr = document.createElement("tr");
    tr.innerHTML = `<td><span class="id-cell"><span class="swatch"></span><span class="pid"></span></span></td>
      <td><input type="number" min="0" max="999" value="${arrival}" aria-label="Arrival"></td>
      <td><input type="number" min="1" max="99" value="${burst}" aria-label="Burst"></td>
      <td><input type="number" min="1" max="99" value="${priority}" aria-label="Priority"></td>
      <td><button type="button" class="del">Remove</button></td>`;
    tr.querySelector(".del").addEventListener("click", () => { tr.remove(); relabel(); update(); });
    tr.querySelectorAll("input").forEach((i) => i.addEventListener("input", update));
    $("proc-rows").appendChild(tr);
  }

  // IDs follow row order, as in the C++ program (P1, P2, ...).
  function relabel() {
    [...$("proc-rows").rows].forEach((tr, k) => {
      const id = `P${k + 1}`;
      tr.querySelector(".pid").textContent = id;
      tr.querySelector(".swatch").style.background = color(id);
      tr.querySelector(".del").setAttribute("aria-label", `Remove ${id}`);
    });
  }

  function readProcs() {
    return [...$("proc-rows").rows].map((tr, k) => {
      const [a, b, p] = [...tr.querySelectorAll("input")].map((i) => (i.value.trim() === "" ? NaN : Number(i.value)));
      return { id: `P${k + 1}`, arrival: a, burst: b, priority: p };
    });
  }

  function loadPreset(k) {
    const pre = PRESETS[k];
    $("proc-rows").innerHTML = "";
    pre.rows.forEach((r) => addRow(...r));
    $("quantum").value = pre.quantum;
    $("preset-note").textContent = pre.note;
    relabel();
    update();
  }

  // ---------- simulation ----------
  function update() {
    stop();
    state.procs = readProcs();
    try {
      if (state.procs.length > 20) throw new Error("Up to 20 processes, the same limit as the C++ version.");
      state.result = simulate(state.procs, state.policy, Number($("quantum").value));
      $("error").textContent = "";
    } catch (e) {
      state.result = null;
      $("error").textContent = e.message;
    }
    state.t = 0;
    draw();
    drawCompare();
  }

  const end = () => (state.result ? state.result.makespan : 0);

  function draw() {
    const r = state.result;
    $("q-wrap").hidden = state.policy !== "RR";
    $("policy-note").textContent = POLICY_NOTES[state.policy];
    // Hand the current state to the optional 3D view (board3d.js); it only listens, never changes the run.
    window.simView = r && { s: snapshot(state.procs, r.gantt, state.t), procs: state.procs, total: end(),
      playing: !!state.timer, interval: 1100 - $("speed").value * 100, color };
    document.dispatchEvent(new CustomEvent("sim:draw", { detail: window.simView }));
    if (!r) {
      ["ready", "done", "gantt", "summary", "results"].forEach((id) => ($(id).innerHTML = ""));
      $("cpu-proc").textContent = "–";
      $("clock").textContent = "–";
      return;
    }
    const s = snapshot(state.procs, r.gantt, state.t);
    $("clock").textContent = state.t;
    $("cpu-proc").textContent = s.running || "idle";
    $("cpu-proc").style.color = s.running ? color(s.running) : "";
    $("cpu-proc").classList.toggle("is-idle", !s.running);
    $("cpu").classList.toggle("busy", !!s.running);
    chips("ready", s.ready, "empty");
    chips("done", s.done, "none yet", true);
    $("future").textContent = s.future.map((f) => f.id).join(", ") || "none";
    drawGantt(r);
    const finished = state.t >= end();
    $("summary").innerHTML = finished ? stats(r) : `<p class="note">Results appear when the run reaches t = ${end()}. Press <b>End</b> to skip ahead.</p>`;
    $("results").innerHTML = finished ? table(r) : "";
    $("play").textContent = state.timer ? "Pause" : finished ? "Replay" : "Play";
  }

  function chips(id, items, emptyText, isDone) {
    $(id).innerHTML = items.length
      ? items.map((i) => `<span class="chip" style="background:${color(i.id)}">${i.id}<small>${isDone ? "done" : `${i.remaining} left`}</small></span>`).join("")
      : `<span class="empty">${emptyText}</span>`;
  }

  function drawGantt(r) {
    const total = end();
    const unit = Math.max(26, Math.min(60, ($("gantt").parentElement.clientWidth - 20) / total));
    let html = "";
    for (const g of r.gantt) {
      const w = (g.end - g.start) * unit;
      const cls = `seg${g.id ? "" : " idle"}${g.start >= state.t ? " future" : ""}`;
      const bg = g.id ? `background:${color(g.id)};` : "";
      html += `<div class="${cls}" style="width:${w}px;${bg}" title="${g.id || "Idle"}: ${g.start}–${g.end}">${g.id || "idle"}</div>`;
    }
    const ticks = [...new Set(r.gantt.flatMap((g) => [g.start, g.end]))]
      .map((x) => `<span class="tick" style="left:${x * unit}px">${x}</span>`).join("");
    $("gantt").style.width = `${total * unit}px`;
    $("gantt").innerHTML = html + ticks + `<span class="cursor" style="left:${state.t * unit}px"></span>`;
  }

  const fmt = (x) => (Number.isInteger(x) ? String(x) : x.toFixed(2));

  function stats(r) {
    return [
      ["Avg waiting", fmt(r.avgWaiting)], ["Avg turnaround", fmt(r.avgTurnaround)], ["Avg response", fmt(r.avgResponse)],
      ["Throughput", `${fmt(r.throughput)} /unit`], ["CPU utilization", `${fmt(r.utilization * 100)}%`], ["Context switches", r.switches],
    ].map(([k, v]) => `<div class="stat"><b>${v}</b><span>${k}</span></div>`).join("");
  }

  function table(r) {
    const head = "<tr><th>Process</th><th>Arrival</th><th>Burst</th><th>Priority</th><th>Completion</th><th>Waiting</th><th>Turnaround</th><th>Response</th></tr>";
    const body = r.rows.map((x) => `<tr><td><span class="swatch" style="background:${color(x.id)}"></span> ${x.id}</td><td>${x.arrival}</td><td>${x.burst}</td><td>${x.priority}</td><td>${x.completion}</td><td>${x.waiting}</td><td>${x.turnaround}</td><td>${x.response}</td></tr>`).join("");
    return `<thead>${head}</thead><tbody>${body}</tbody>`;
  }

  // ---------- comparison ----------
  function drawCompare() {
    if (!state.result) { ["compare", "bars"].forEach((id) => ($(id).innerHTML = "")); $("verdict").textContent = ""; return; }
    const q = Number($("quantum").value);
    const runs = Object.keys(POLICIES).map((k) => ({ k, r: simulate(state.procs, k, q) }));
    const cols = [
      ["Avg waiting", (r) => r.avgWaiting, "min"], ["Avg turnaround", (r) => r.avgTurnaround, "min"],
      ["Avg response", (r) => r.avgResponse, "min"], ["Longest wait", (r) => Math.max(...r.rows.map((x) => x.waiting)), "min"],
      ["Throughput", (r) => r.throughput, "max"], ["Utilization", (r) => r.utilization * 100, "max"], ["Switches", (r) => r.switches, "min"],
    ];
    const best = cols.map(([, f, dir]) => (dir === "min" ? Math.min : Math.max)(...runs.map(({ r }) => f(r))));
    const head = `<tr><th>Policy</th>${cols.map(([h]) => `<th>${h}</th>`).join("")}</tr>`;
    const body = runs.map(({ k, r }) => `<tr class="${k === state.policy ? "current" : ""}"><td>${POLICIES[k].short}${k === "RR" ? ` (q=${q})` : ""}</td>${
      cols.map(([h, f], i) => `<td class="${Math.abs(f(r) - best[i]) < 1e-9 ? "best" : ""}">${fmt(f(r))}${h === "Utilization" ? "%" : ""}</td>`).join("")}</tr>`).join("");
    $("compare").innerHTML = `<thead>${head}</thead><tbody>${body}</tbody>`;

    $("bars").innerHTML = cols.slice(0, 3).map(([h, f], i) => {
      const max = Math.max(...runs.map(({ r }) => f(r))) || 1;
      return `<div class="bar-group"><h4>${h} (lower is better)</h4>${runs.map(({ k, r }) =>
        `<div class="bar-row"><span>${POLICIES[k].short}</span><div class="bar${Math.abs(f(r) - best[i]) < 1e-9 ? " best" : ""}" style="width:${Math.max(2, (f(r) / max) * 100)}%"></div><span>${fmt(f(r))}</span></div>`).join("")}</div>`;
    }).join("");

    const winners = (i) => runs.filter(({ r }) => Math.abs(cols[i][1](r) - best[i]) < 1e-9).map(({ k }) => POLICIES[k].short);
    const list = (a) => (a.length < 3 ? a.join(" and ") : `${a.slice(0, -1).join(", ")} and ${a.at(-1)}`);
    const prio = runs.find(({ k }) => k === "PRIORITY").r;
    const worst = prio.rows.reduce((a, b) => (b.waiting > a.waiting ? b : a));
    const [wa, ra] = [winners(0), winners(2)];
    const [w, rsp] = [list(wa), list(ra)];
    $("verdict").innerHTML = (wa.length === runs.length && ra.length === runs.length
      ? "On this workload, every policy gives the same average waiting time and first response. "
      : w === rsp
      ? `On this workload, <b>${w}</b> ${wa.length > 1 ? "give" : "gives"} both the lowest average waiting time and the fastest first response. `
      : `On this workload, <b>${w}</b> ${wa.length > 1 ? "give" : "gives"} the lowest average waiting time and <b>${rsp}</b> the fastest first response. `) +
      `Under Priority, <b>${worst.id}</b> waits longest (${worst.waiting} units)${worst.waiting > prio.avgWaiting * 1.5 ? ", the kind of delay that turns into starvation when high-priority work keeps coming" : ""}.`;
  }

  // ---------- playback ----------
  function tick() {
    if (state.t >= end()) { stop(); draw(); return; }
    state.t += 1;
    draw();
    if (state.t >= end()) stop(), draw();
  }
  function stop() { clearInterval(state.timer); state.timer = null; }
  function play() {
    if (!state.result) return;
    if (state.timer) { stop(); draw(); return; }
    if (state.t >= end()) state.t = 0;
    state.timer = setInterval(tick, 1100 - $("speed").value * 100);
    draw();
  }

  // ---------- wiring ----------
  $("preset").innerHTML = PRESETS.map((p, k) => `<option value="${k}">${p.name}</option>`).join("");
  $("preset").addEventListener("change", (e) => loadPreset(+e.target.value));
  $("tabs").innerHTML = Object.entries(POLICIES).map(([k, p]) =>
    `<button type="button" role="tab" data-k="${k}" aria-selected="${k === state.policy}">${p.short}</button>`).join("");
  $("tabs").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-k]");
    if (!b) return;
    state.policy = b.dataset.k;
    $("tabs").querySelectorAll("button").forEach((x) => x.setAttribute("aria-selected", x === b));
    update();
  });
  $("quantum").addEventListener("input", update);
  $("add").addEventListener("click", () => {
    if ($("proc-rows").rows.length >= 20) return;
    const last = readProcs().pop();
    addRow(last ? (last.arrival || 0) + 1 : 0, 3, 2);
    relabel();
    update();
  });
  $("random").addEventListener("click", () => {
    $("proc-rows").innerHTML = "";
    const n = 4 + Math.floor(Math.random() * 3);
    for (let k = 0; k < n; k++) addRow(Math.floor(Math.random() * 8), 1 + Math.floor(Math.random() * 7), 1 + Math.floor(Math.random() * 5));
    $("preset-note").textContent = "A random set. Press Random again for another.";
    relabel();
    update();
  });
  $("play").addEventListener("click", play);
  $("step").addEventListener("click", () => { stop(); tick(); });
  $("reset").addEventListener("click", () => { stop(); state.t = 0; draw(); });
  $("end").addEventListener("click", () => { stop(); state.t = end(); draw(); });
  $("speed").addEventListener("input", () => { if (state.timer) { stop(); play(); } });

  loadPreset(0);
})();
