type JobTask<T> = () => Promise<T> | T;

export interface JobQueueEntry {
  label: string;
  queuedAt: number;
  startedAt?: number;
}

export interface JobQueueStats {
  queued: number;
  active: number;
  completed: number;
  failed: number;
}

export class JobQueue {
  private tail: Promise<void> = Promise.resolve();
  private queued = 0;
  private active = 0;
  private completed = 0;
  private failed = 0;
  private readonly name: string;

  constructor(name: string) {
    this.name = name;
  }

  enqueue<T>(label: string, task: JobTask<T>): Promise<T> {
    const entry: JobQueueEntry = {
      label,
      queuedAt: performance.now(),
    };

    this.queued += 1;
    this.log("queued", entry);

    const next = this.tail.then(async () => {
      this.queued -= 1;
      this.active += 1;
      entry.startedAt = performance.now();
      this.log("start", entry);
      const startedAt = entry.startedAt;

      try {
        const result = await task();
        this.completed += 1;
        this.log("finish", entry, startedAt);
        return result;
      } catch (error) {
        this.failed += 1;
        this.log("fail", entry, startedAt, error);
        throw error;
      } finally {
        this.active -= 1;
      }
    });

    this.tail = next.then(
      () => undefined,
      () => undefined,
    );

    return next;
  }

  stats(): JobQueueStats {
    return {
      queued: this.queued,
      active: this.active,
      completed: this.completed,
      failed: this.failed,
    };
  }

  private log(
    event: "queued" | "start" | "finish" | "fail",
    entry: JobQueueEntry,
    startedAt?: number,
    error?: unknown,
  ) {
    const queuedMs = Math.round(performance.now() - entry.queuedAt);
    const activeMs = startedAt ? Math.round(performance.now() - startedAt) : undefined;
    const prefix = `[JobQueue:${this.name}] ${event} ${entry.label}`;

    if (event === "fail") {
      console.warn(prefix, {
        queuedMs,
        activeMs,
        stats: this.stats(),
        error,
      });
      return;
    }

    if (event === "finish" && activeMs !== undefined && activeMs >= 250) {
      console.info(prefix, {
        queuedMs,
        activeMs,
        stats: this.stats(),
      });
      return;
    }

    if (event === "start") {
      console.debug(prefix, { queuedMs, stats: this.stats() });
    }
  }
}

export const appJobQueues = {
  writes: new JobQueue("writes"),
  receipts: new JobQueue("receipts"),
  profile: new JobQueue("profile"),
} as const;

export function enqueueWrite<T>(label: string, task: JobTask<T>) {
  return appJobQueues.writes.enqueue(label, task);
}

export function enqueueReceipt<T>(label: string, task: JobTask<T>) {
  return appJobQueues.receipts.enqueue(label, task);
}

export function enqueueProfile<T>(label: string, task: JobTask<T>) {
  return appJobQueues.profile.enqueue(label, task);
}

export function getJobQueueSnapshot() {
  return {
    writes: appJobQueues.writes.stats(),
    receipts: appJobQueues.receipts.stats(),
    profile: appJobQueues.profile.stats(),
  };
}
