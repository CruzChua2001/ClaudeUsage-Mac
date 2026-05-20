export interface UsageEvent {
  timestamp: number; // ms since epoch
  model: string;     // e.g. "claude-opus-4-7", "claude-sonnet-4-6", "claude-haiku-4-5"
  inputTokens: number;
  outputTokens: number;
  cacheCreate: number;
  cacheRead: number;
  sessionId: string;
  file: string;
}

export type UsageStats =
  | {
      active: true;
      percent: number;
      elapsedMs: number;
      remainingMs: number;
      resetAt: number;
      tokensInWindow: number;
      weightedTokens: number;
      eventsInWindow: number;
      sourceFileCount: number;
    }
  | {
      active: false;
      sourceFileCount?: number;
      error?: boolean;
    };
