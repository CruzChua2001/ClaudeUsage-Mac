import { app, ipcMain, nativeImage } from 'electron';
import * as path from 'path';
import { menubar } from 'menubar';
import { findJsonlFiles } from './usage/paths';
import { parseJsonl } from './usage/parse';
import { computeWindow } from './usage/window';
import type { UsageStats } from './usage/types';
import { renderDonutPng, accentForPercent } from './tray-icon';

app.dock?.hide();

const iconPath = path.join(__dirname, '..', 'assets', 'tray-icon.png');

const mb = menubar({
  index: `file://${path.join(__dirname, 'renderer', 'index.html')}`,
  tooltip: 'Claude Usage',
  icon: iconPath,
  browserWindow: {
    width: 260,
    height: 282,
    transparent: false,
    webPreferences: {
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js'),
    },
  },
});

function updateTray(stats: UsageStats): void {
  const percent = stats.active ? stats.percent : 0;
  const accent = stats.active ? accentForPercent(stats.percent) : '#636366';
  const png = renderDonutPng({ size: 44, strokeWidth: 6, radius: 16, percent, accent });
  const img = nativeImage.createFromBuffer(png, { scaleFactor: 2 });
  mb.tray.setImage(img);
  mb.tray.setTitle(stats.active ? ` ${Math.round(stats.percent * 100)}%` : '');
}

async function refresh(): Promise<UsageStats> {
  try {
    const files = await findJsonlFiles();
    if (files.length === 0) {
      const stats: UsageStats = { active: false, sourceFileCount: 0 };
      mb.window?.webContents.send('usage:update', stats);
      updateTray(stats);
      return stats;
    }
    const allEvents = (await Promise.all(files.map(parseJsonl))).flat();
    const stats = computeWindow(allEvents, Date.now(), files.length);
    mb.window?.webContents.send('usage:update', stats);
    updateTray(stats);
    return stats;
  } catch (err) {
    console.error('[ClaudeUsage] refresh error:', err);
    const stats: UsageStats = { active: false, error: true };
    mb.window?.webContents.send('usage:update', stats);
    updateTray(stats);
    return stats;
  }
}

mb.on('ready', () => {
  if (!app.getLoginItemSettings().openAtLogin) {
    app.setLoginItemSettings({ openAtLogin: true, openAsHidden: true });
  }

  refresh();
  setInterval(refresh, 60_000);
});

mb.on('after-show', () => {
  refresh();
});

ipcMain.handle('usage:refresh', refresh);
ipcMain.on('app:quit', () => app.quit());
