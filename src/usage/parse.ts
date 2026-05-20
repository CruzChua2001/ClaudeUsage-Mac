import * as fs from 'fs';
import * as readline from 'readline';
import * as path from 'path';
import type { UsageEvent } from './types';

interface RawUsage {
  input_tokens?: number;
  cache_creation_input_tokens?: number;
  cache_read_input_tokens?: number;
  output_tokens?: number;
}

interface RawRecord {
  type?: string;
  timestamp?: string;
  model?: string;
  usage?: RawUsage;
  message?: { model?: string; usage?: RawUsage };
}

export async function parseJsonl(file: string): Promise<UsageEvent[]> {
  const sessionId = path.basename(file, '.jsonl');
  const events: UsageEvent[] = [];
  const stream = fs.createReadStream(file, { encoding: 'utf8' });
  const rl = readline.createInterface({ input: stream, crlfDelay: Infinity });

  for await (const line of rl) {
    if (!line.trim()) continue;
    let record: RawRecord;
    try {
      record = JSON.parse(line) as RawRecord;
    } catch {
      continue;
    }
    if (!record.timestamp) continue;
    const ts = Date.parse(record.timestamp);
    if (isNaN(ts)) continue;

    const usage: RawUsage | undefined =
      record.usage ?? record.message?.usage;
    if (!usage) continue;

    const model = record.message?.model ?? record.model ?? 'unknown';

    events.push({
      timestamp: ts,
      model,
      inputTokens: usage.input_tokens ?? 0,
      outputTokens: usage.output_tokens ?? 0,
      cacheCreate: usage.cache_creation_input_tokens ?? 0,
      cacheRead: usage.cache_read_input_tokens ?? 0,
      sessionId,
      file,
    });
  }

  return events;
}
