/**
 * A fixed ServiceEnv for unit tests: the clock is set by the test and ids are
 * sequential, so results are the same on every run (ADR 012, NFR 30).
 */
import type { ServiceEnv } from "../services/common";
import { NOW_MS } from "./fixtures";

export function testEnv(startMs = NOW_MS): ServiceEnv & { advance(ms: number): void } {
  let now = startMs;
  let n = 0;
  return {
    nowMs: () => now,
    nowIso: () => new Date(now).toISOString(),
    demoStamp: () => new Date(now).toISOString(),
    newId: (prefix) => `${prefix}-test${++n}`, // "test" so ids never collide with the seed's (p-1, b-…)
    token: () => `tok${++n}`,
    advance(ms) {
      now += ms;
    },
  };
}
