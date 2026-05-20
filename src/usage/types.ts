export interface UsageEvent {
  timestamp: number; // ms since epoch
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
      eventsInWindow: number;
      sourceFileCount: number;
    }
  | {
      active: false;
      sourceFileCount?: number;
      error?: boolean;
    };
