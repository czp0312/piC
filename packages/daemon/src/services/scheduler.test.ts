import { describe, expect, it } from "vitest";
import { computeNextCronTimestamp, computeNextRunAt } from "./scheduler.js";

describe("scheduler cron & next-run computation", () => {
  it("computes next trigger for step, fixed, and weekday crons in local time", () => {
    const base = new Date(2026, 11, 7, 8, 50, 0); // Monday Dec 7 2026 08:50 local
    const next15 = computeNextCronTimestamp("*/15 * * * *", base);
    expect(next15).toBeDefined();
    expect(new Date(next15!).getMinutes()).toBe(0);
    expect(new Date(next15!).getHours()).toBe(9);

    const nextWeekday = computeNextCronTimestamp("30 9 * * 1-5", base);
    expect(nextWeekday).toBeDefined();
    expect(new Date(nextWeekday!).getHours()).toBe(9);
    expect(new Date(nextWeekday!).getMinutes()).toBe(30);

    // Sunday = 7 alias should match getDay() === 0
    const saturdayNight = new Date(2026, 11, 5, 23, 0, 0); // Sat Dec 5 2026
    const sundayCron = computeNextCronTimestamp("0 10 * * 7", saturdayNight);
    expect(sundayCron).toBeDefined();
    expect(new Date(sundayCron!).getDay()).toBe(0);
    expect(new Date(sundayCron!).getHours()).toBe(10);
  });

  it("rejects malformed cron expressions", () => {
    expect(computeNextCronTimestamp("not a cron")).toBeUndefined();
    expect(computeNextCronTimestamp("* * *")).toBeUndefined();
    expect(computeNextCronTimestamp("99 * * * *")).toBeUndefined();
  });

  it("computes nextRunAt accurately across cron, interval, once, and paused tasks", () => {
    const now = new Date("2026-12-08T03:00:00.000Z");
    const intervalNext = computeNextRunAt(
      {
        id: "t1",
        title: "Interval check",
        prompt: "ping",
        enabled: true,
        status: "active",
        scheduleKind: "interval",
        intervalMinutes: 30,
        recurring: true,
        runCount: 0,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      },
      now,
    );
    expect(intervalNext).toBe("2026-12-08T03:30:00.000Z");

    const pausedNext = computeNextRunAt(
      {
        id: "t2",
        title: "Paused",
        prompt: "ping",
        enabled: false,
        status: "paused",
        scheduleKind: "interval",
        intervalMinutes: 30,
        recurring: true,
        runCount: 0,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      },
      now,
    );
    expect(pausedNext).toBeUndefined();

    const completedOnce = computeNextRunAt(
      {
        id: "t3",
        title: "Once",
        prompt: "ping",
        enabled: true,
        status: "active",
        scheduleKind: "once",
        runAt: "2026-12-08T04:00:00.000Z",
        recurring: false,
        maxRuns: 1,
        runCount: 1,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      },
      now,
    );
    expect(completedOnce).toBeUndefined();
  });
});
