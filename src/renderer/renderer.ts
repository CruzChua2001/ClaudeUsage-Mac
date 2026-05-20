// NOTE: this file is intentionally a script, not a module — no `import` or
// `export` statements. tsc emits CommonJS boilerplate (`Object.defineProperty(
// exports, ...)`) for module files, and `exports` is undefined in the renderer
// (contextIsolation: true), which would throw a ReferenceError and halt all
// rendering. Keep types inlined here.

type UsageStats =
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

interface Window {
  usageAPI: {
    onUpdate: (cb: (stats: UsageStats) => void) => void;
    refresh: () => Promise<UsageStats>;
    quit: () => void;
  };
}

const countdown = document.getElementById('countdown') as HTMLElement;
const countdownSub = document.getElementById('countdown-sub') as HTMLElement;
const elapsedRow = document.getElementById('elapsed-row') as HTMLElement;
const resetRow = document.getElementById('reset-row') as HTMLElement;
const tokensRow = document.getElementById('tokens-row') as HTMLElement;
const btnRefresh = document.getElementById('btn-refresh') as HTMLButtonElement;
const btnQuit = document.getElementById('btn-quit') as HTMLButtonElement;

let lastStats: UsageStats | null = null;

function fmtMs(ms: number): string {
  if (ms <= 0) return '0m';
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  return h > 0 ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`;
}

function fmtTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M tokens`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K tokens`;
  return `${n} tokens`;
}

function accentForPercent(pct: number): string {
  if (pct < 0.6) return '#34c759';
  if (pct < 0.85) return '#ff9f0a';
  return '#ff453a';
}

function fmtClock(ts: number): string {
  return new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function render(stats: UsageStats): void {
  lastStats = stats;

  if (!stats.active) {
    const msg = (stats as { error?: boolean }).error
      ? 'Read error'
      : (stats as { sourceFileCount?: number }).sourceFileCount === 0
      ? 'No data found'
      : 'No active window';
    document.body.style.setProperty('--accent', '#636366');
    countdown.textContent = '—';
    countdownSub.textContent = msg;
    resetRow.textContent = '';
    elapsedRow.textContent = '';
    tokensRow.textContent =
      (stats as { sourceFileCount?: number }).sourceFileCount === 0
        ? 'Open Claude Code to start tracking'
        : '';
    return;
  }

  const accent = accentForPercent(stats.percent);
  document.body.style.setProperty('--accent', accent);

  const remaining = Math.max(0, stats.resetAt - Date.now());
  countdown.textContent = fmtMs(remaining);
  countdownSub.textContent = 'until reset';

  resetRow.textContent = `Resets at ${fmtClock(stats.resetAt)}`;
  elapsedRow.textContent = `${Math.round(stats.percent * 100)}% used · ${fmtMs(stats.elapsedMs)} elapsed`;
  tokensRow.textContent = fmtTokens(stats.tokensInWindow);
}

function tickCountdown(): void {
  if (!lastStats || !lastStats.active) return;
  const remaining = Math.max(0, lastStats.resetAt - Date.now());
  countdown.textContent = fmtMs(remaining);
}

window.usageAPI.onUpdate(render);

window.usageAPI.refresh().then(render).catch(() => render({ active: false, error: true } as UsageStats));

setInterval(tickCountdown, 30_000);

btnRefresh.addEventListener('click', () => {
  btnRefresh.disabled = true;
  btnRefresh.classList.add('loading');
  window.usageAPI.refresh().then(render).catch(() => render({ active: false, error: true } as UsageStats)).finally(() => {
    btnRefresh.disabled = false;
    btnRefresh.classList.remove('loading');
  });
});

btnQuit.addEventListener('click', () => {
  window.usageAPI.quit();
});
