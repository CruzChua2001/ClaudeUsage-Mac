import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

async function walk(dir: string, depth: number): Promise<string[]> {
  if (depth < 0) return [];
  let entries: fs.Dirent[];
  try {
    entries = await fs.promises.readdir(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  const results: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...(await walk(full, depth - 1)));
    } else if (entry.isFile() && entry.name.endsWith('.jsonl')) {
      results.push(full);
    }
  }
  return results;
}

export async function findJsonlFiles(): Promise<string[]> {
  const home = os.homedir();
  const roots = [
    path.join(home, '.config', 'claude', 'projects'),
    path.join(home, '.claude', 'projects'),
  ];
  const found = new Set<string>();
  for (const root of roots) {
    for (const file of await walk(root, 3)) {
      found.add(path.resolve(file));
    }
  }
  return Array.from(found);
}
