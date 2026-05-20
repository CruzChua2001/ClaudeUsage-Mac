import type { UsageEvent, UsageStats } from './types';

const FIVE_HOURS = 5 * 60 * 60 * 1000;

interface Block {
  start: number;
  end: number;
  events: UsageEvent[];
}

function buildBlocks(events: UsageEvent[]): Block[] {
  if (events.length === 0) return [];
  const sorted = [...events].sort((a, b) => a.timestamp - b.timestamp);
  const blocks: Block[] = [];
  let current: Block = {
    start: sorted[0].timestamp,
    end: sorted[0].timestamp + FIVE_HOURS,
    events: [sorted[0]],
  };
  for (let i = 1; i < sorted.length; i++) {
    const ev = sorted[i];
    if (ev.timestamp - sorted[i - 1].timestamp >= FIVE_HOURS) {
      blocks.push(current);
      current = { start: ev.timestamp, end: ev.timestamp + FIVE_HOURS, events: [ev] };
    } else {
      current.events.push(ev);
    }
  }
  blocks.push(current);
  return blocks;
}

export function computeWindow(
  events: UsageEvent[],
  now = Date.now(),
  sourceFileCount = 0
): UsageStats {
  const blocks = buildBlocks(events);
  const active = blocks.find((b) => now < b.end && now >= b.start);

  if (!active) {
    return { active: false, sourceFileCount };
  }

  const elapsedMs = now - active.start;
  const remainingMs = active.end - now;
  const percent = Math.min(1, elapsedMs / FIVE_HOURS);
  const tokensInWindow = active.events.reduce(
    (sum, e) => sum + e.inputTokens + e.outputTokens + e.cacheCreate + e.cacheRead,
    0
  );

  return {
    active: true,
    percent,
    elapsedMs,
    remainingMs,
    resetAt: active.end,
    tokensInWindow,
    eventsInWindow: active.events.length,
    sourceFileCount,
  };
}
