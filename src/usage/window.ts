import type { UsageEvent, UsageStats } from './types';

const FIVE_HOURS = 5 * 60 * 60 * 1000;

// Per-model token weights. Anthropic's /usage weights tokens differently
// per model (Opus burns the cap fastest). Ratios derived from input-token
// pricing: Opus $15/MT (1.0), Sonnet $3/MT (0.2), Haiku $0.80/MT (~0.053).
// Cache reads cost ~10% of fresh input, cache creation ~1.25×.
function modelWeight(model: string): number {
  const m = model.toLowerCase();
  if (m.includes('opus')) return 1.0;
  if (m.includes('sonnet')) return 0.2;
  if (m.includes('haiku')) return 0.053;
  return 0.2; // unknown → assume sonnet-ish
}

// Effective Opus-equivalent token cap per 5-hour window. Once weighted
// tokens are computed, this is the denominator for the percent.
// Calibrated 2026-05-20: 4.1M weighted = 19% per /usage. Bumped slightly to
// 22.5M after observed 1% over-read; biases the percent toward matching /usage.
// Recalibrate if you switch plan tiers: cap = weightedTokens / (usagePercent/100).
const PLAN_CAP_WEIGHTED_TOKENS = 22_500_000;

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
  // Raw token total (for display) — sum everything for accurate token count.
  const tokensInWindow = active.events.reduce(
    (sum, e) => sum + e.inputTokens + e.outputTokens + e.cacheCreate + e.cacheRead,
    0
  );

  // Opus-equivalent weighted tokens (for the percent). Each event contributes
  // its tokens × the model's weight; cache reads are downweighted further.
  const weightedTokens = active.events.reduce((sum, e) => {
    const w = modelWeight(e.model);
    return sum + w * (e.inputTokens + e.outputTokens + 1.25 * e.cacheCreate + 0.1 * e.cacheRead);
  }, 0);

  const percent = Math.min(1, weightedTokens / PLAN_CAP_WEIGHTED_TOKENS);

  return {
    active: true,
    percent,
    elapsedMs,
    remainingMs,
    resetAt: active.end,
    tokensInWindow,
    weightedTokens,
    eventsInWindow: active.events.length,
    sourceFileCount,
  };
}
