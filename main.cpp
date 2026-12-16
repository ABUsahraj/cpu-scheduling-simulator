#include <iostream>
#include <iomanip>
using namespace std;

const int MAX = 20;
const int MAX_SEG = 10000;

struct Process
{
    int id;
    int arrival;
    int burst;
    int priority;

    int completion;
    int waiting;
    int turnaround;
    int response;
    int firstStart;
};

void printResults(Process p[], int n,
                  int seg[], int start[], int end[],
                  int count, int totalBurst, int finishTime)
{

    double avgWaiting = 0;
    double avgTurnaround = 0;
    double avgResponse = 0;

    cout << "\nGantt Chart:\n";

    for (int i = 0; i < count; i++)
    {
        if (seg[i] == -1)
            cout << "| Idle ";
        else
            cout << "| P" << seg[i] << " ";
    }
    cout << "|\n";

    for (int i = 0; i < count; i++)
    {
        cout << start[i] << "\t";
    }
    cout << finishTime << endl;

    cout << "\nProcess\tWaiting\tTurnaround\tResponse\n";

    for (int i = 0; i < n; i++)
    {
        p[i].turnaround = p[i].completion - p[i].arrival;
        p[i].waiting = p[i].turnaround - p[i].burst;

        avgWaiting += p[i].waiting;
        avgTurnaround += p[i].turnaround;
        avgResponse += p[i].response;

        cout << "P" << p[i].id << "\t"
             << p[i].waiting << "\t"
             << p[i].turnaround << "\t\t"
             << p[i].response << endl;
    }

    cout << fixed << setprecision(2);

    cout << "\nAverage Waiting Time: "
         << avgWaiting / n << endl;

    cout << "Average Turnaround Time: "
         << avgTurnaround / n << endl;

    cout << "Average Response Time: "
         << avgResponse / n << endl;

    cout << "Throughput: "
         << (double)n / finishTime << endl;

    cout << "CPU Utilization: "
         << (double)totalBurst / finishTime * 100
         << "%\n";
}

// FCFS, SJF and Priority
void nonPreemptive(Process original[], int n, int type)
{

    Process p[MAX];

    bool done[MAX] = {false};

    int seg[MAX_SEG], start[MAX_SEG], end[MAX_SEG];
    int count = 0;

    int time = 0;
    int completed = 0;
    int totalBurst = 0;

    for (int i = 0; i < n; i++)
    {
        p[i] = original[i];
        totalBurst += p[i].burst;
    }

    while (completed < n)
    {

        int selected = -1;

        for (int i = 0; i < n; i++)
        {

            if (done[i] || p[i].arrival > time)
                continue;

            if (selected == -1)
            {
                selected = i;
            }
            else
            {

                // FCFS
                if (type == 1)
                {
                    if (p[i].arrival < p[selected].arrival)
                        selected = i;
                }

                // SJF
                else if (type == 2)
                {
                    if (p[i].burst < p[selected].burst)
                        selected = i;
                    else if (p[i].burst == p[selected].burst &&
                             p[i].arrival < p[selected].arrival)
                        selected = i;
                }

                // Priority
                else if (type == 3)
                {
                    if (p[i].priority < p[selected].priority)
                        selected = i;
                    else if (p[i].priority == p[selected].priority &&
                             p[i].arrival < p[selected].arrival)
                        selected = i;
                }
            }
        }

        // CPU idle
        if (selected == -1)
        {

            int nextArrival = 999999;

            for (int i = 0; i < n; i++)
            {
                if (!done[i] && p[i].arrival < nextArrival)
                    nextArrival = p[i].arrival;
            }

            seg[count] = -1;
            start[count] = time;
            end[count] = nextArrival;
            count++;

            time = nextArrival;
            continue;
        }

        // Run selected process
        p[selected].firstStart = time;
        p[selected].response = time - p[selected].arrival;

        seg[count] = p[selected].id;
        start[count] = time;
        end[count] = time + p[selected].burst;
        count++;

        time += p[selected].burst;

        p[selected].completion = time;

        done[selected] = true;
        completed++;
    }

    printResults(p, n, seg, start, end,
                 count, totalBurst, time);
}

// Round Robin
void roundRobin(Process original[], int n, int quantum)
{

    Process p[MAX];

    int remaining[MAX];

    bool added[MAX] = {false};

    int queue[100000];
    int front = 0, rear = 0;

    int seg[MAX_SEG], start[MAX_SEG], end[MAX_SEG];
    int count = 0;

    int time = 0;
    int completed = 0;
    int totalBurst = 0;

    for (int i = 0; i < n; i++)
    {
        p[i] = original[i];
        remaining[i] = p[i].burst;
        totalBurst += p[i].burst;
    }

    while (completed < n)
    {

        // Add arrived processes to ready queue
        for (int i = 0; i < n; i++)
        {
            if (!added[i] && p[i].arrival <= time)
            {
                queue[rear++] = i;
                added[i] = true;
            }
        }

        // CPU idle
        if (front == rear)
        {

            int nextArrival = 999999;

            for (int i = 0; i < n; i++)
            {
                if (!added[i] && p[i].arrival < nextArrival)
                    nextArrival = p[i].arrival;
            }

            seg[count] = -1;
            start[count] = time;
            end[count] = nextArrival;
            count++;

            time = nextArrival;
            continue;
        }

        int current = queue[front++];

        // First response time
        if (remaining[current] == p[current].burst)
        {
            p[current].firstStart = time;
            p[current].response = time - p[current].arrival;
        }

        int runTime;

        if (remaining[current] > quantum)
            runTime = quantum;
        else
            runTime = remaining[current];

        seg[count] = p[current].id;
        start[count] = time;
        end[count] = time + runTime;
        count++;

        time += runTime;
        remaining[current] -= runTime;

        // Add new arrivals
        for (int i = 0; i < n; i++)
        {
            if (!added[i] && p[i].arrival <= time)
            {
                queue[rear++] = i;
                added[i] = true;
            }
        }

        if (remaining[current] > 0)
        {
            queue[rear++] = current;
        }
        else
        {
            p[current].completion = time;
            completed++;
        }
    }

    printResults(p, n, seg, start, end,
                 count, totalBurst, time);
}

int main()
{

    int n;

    Process p[MAX];

    cout << "CPU Scheduling Simulator\n";

    cout << "Enter number of processes (1-20): ";
    cin >> n;

    if (n < 1 || n > MAX)
    {
        cout << "Invalid number of processes\n";
        return 0;
    }

    for (int i = 0; i < n; i++)
    {

        p[i].id = i + 1;

        cout << "\nProcess P" << i + 1 << endl;

        cout << "Arrival Time: ";
        cin >> p[i].arrival;

        cout << "Burst Time: ";
        cin >> p[i].burst;

        cout << "Priority: ";
        cin >> p[i].priority;

        if (p[i].arrival < 0 || p[i].burst <= 0)
        {
            cout << "Invalid process data\n";
            return 0;
        }
    }

    int quantum;

    cout << "\nEnter Time Quantum: ";
    cin >> quantum;

    if (quantum <= 0)
    {
        cout << "Invalid quantum\n";
        return 0;
    }

    cout << "\n========== FCFS ==========\n";
    nonPreemptive(p, n, 1);

    cout << "\n========== SJF ==========\n";
    nonPreemptive(p, n, 2);

    cout << "\n========== Priority ==========\n";
    nonPreemptive(p, n, 3);

    cout << "\n========== Round Robin ==========\n";
    roundRobin(p, n, quantum);

    return 0;
}