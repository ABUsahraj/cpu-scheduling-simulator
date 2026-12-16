# CPU Scheduling Simulator

## Overview
This is a console program for the Operating Systems course project. It
simulates one CPU and a ready queue, then runs four scheduling policies on
the same set of processes so their results can be compared fairly:
- First-Come, First-Served (FCFS)
- Shortest-Job-First (SJF), nonpreemptive
- Priority scheduling, nonpreemptive
- Round Robin (RR), with a user-defined time quantum

For each policy the program prints a Gantt chart, per-process waiting /
turnaround / response times, and the averages plus throughput and CPU
utilization for the whole workload.

## Tools and languages used
- **Language:** C++ (C++11 or later)
- **Compiler:** g++ (MinGW-w64), version 15.2.0
- **Editor:** Visual Studio Code
- **Version control:** Git / GitHub
- No external libraries, frameworks, or graphical toolkits are used — only
  the C++ standard library (`iostream`, `iomanip`).

## User interface
This is a **console-based program only**; there is no graphical interface
(a GUI is not required by the assignment). The screenshot below shows a
sample run in the terminal:

<!-- Add a screenshot here: run the program, take a screenshot of the
terminal output, save it as e.g. `screenshot.png` in this folder, then
replace the line below with: -->
![Sample run](screenshot.png)

## Prerequisites
- A C++ compiler that supports C++11 or later (tested with g++ 15.2.0 / MinGW on Windows).
- No external libraries are required.

## How to run — step by step

**1. Open a terminal in the project folder.**
In VS Code: ``Ctrl + ` `` opens a terminal already inside the folder.

**2. Compile the program.**
```
g++ main.cpp -o scheduler.exe
```
This produces `scheduler.exe`. If nothing is printed and no red error
appears, the build succeeded.

**3. Run it with one of the provided workload files.**
PowerShell does not support the `<` redirection operator directly, so run
the command through Command Prompt instead:
```
cmd /c "scheduler.exe < input1.txt"
```

**4. (Optional) Save the output to a file** instead of only printing it to
the screen:
```
cmd /c "scheduler.exe < input1.txt > out1.txt"
```

**5. Repeat step 3 or 4** with `input2.txt`, `input3.txt`, and `input4.txt`
to see the other required workloads.

## Input format
Plain text, read in this exact order:
```
<number of processes>
<arrival> <burst> <priority>   (one line per process, in this order)
...
<time quantum>
```
Process IDs are not read from the file; they are assigned automatically in
input order (P1, P2, P3, ...). Priority is a positive integer where a
**smaller number means higher priority**.

Example (`input1.txt`):
```
3
0 5 2
1 3 1
10 2 3
4
```
This means: 3 processes. P1 arrives at time 0, needs 5 units of CPU time,
priority 2. P2 arrives at time 1, needs 3 units, priority 1. P3 arrives at
time 10, needs 2 units, priority 3. Round Robin quantum = 4.

## Tie-breaking rule
When two processes are equal on the scheduling policy's main criterion
(same burst for SJF, same priority for Priority scheduling), the one that
arrived earlier is chosen. If both arrived at the same time, the one
entered earlier in the input file is chosen.

## Workloads included
- `input1.txt` — different arrival times, includes a CPU idle period.
- `input2.txt` — several processes arriving at the same time, mixed short
  and long bursts.
- `input3.txt` — different priorities, including a tie in priority.
- `input4.txt` — custom workload designed to show the starvation risk of
  Priority scheduling: a low-priority process keeps losing the CPU to
  higher-priority processes that keep arriving.

## Example run
```
cmd /c "scheduler.exe < input1.txt"
```
Output includes a Gantt chart line, a per-process table (waiting,
turnaround, response), and averages plus throughput and CPU utilization,
printed once for each of the four policies.
## Interactive web version (`web/`)
The same simulator in the browser, for people who want to try it without a compiler.
Enter processes (or pick one of the four workloads above), choose a policy, and press
**Play** to watch the ready queue, the CPU and the Gantt chart move one time unit at a
time. A comparison table runs the same processes under every policy. It also includes
SRTF (preemptive SJF) as an extension.

- Open `web/index.html` through any static server, e.g. `python -m http.server --directory web`,
  then go to `http://localhost:8000`.
- `node web/test.mjs` checks the JavaScript scheduler against the textbook examples and
  confirms it gives the same averages, throughput and utilization as `main.cpp` on
  `input1.txt` to `input4.txt` (`out1.txt` to `out4.txt`).
