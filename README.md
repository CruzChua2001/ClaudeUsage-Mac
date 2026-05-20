# Claude Code Usage — macOS Menu Bar App

A lightweight menu bar app that reads your local Claude Code session logs and shows how far into your current 5-hour Max plan window you are.

No network calls. No API keys. Reads only local JSONL files.

## What it shows

- **Donut ring** — percentage of the 5-hour window elapsed (green → orange → red)
- **Elapsed time** — e.g. "1h 23m elapsed / 5h"
- **Reset time** — local clock time when the window resets, e.g. "Resets at 4:32 PM"
- **Token total** — aggregate tokens (input + output + cache) in the current window
- **Tray title** — integer percent next to the icon, e.g. ` 87%`

## Requirements

- macOS 12 Monterey or newer
- Node.js 20+

## Install & run (development)

```bash
npm install
npm start
```

The app icon appears in the menu bar. Click it to open the dropdown.

## Build a distributable `.dmg`

```bash
npm run dist
```

Output lands in `release/`. On first launch of the unsigned build, right-click the `.app` → **Open** to bypass Gatekeeper.

## Login Item

On first run the app calls `app.setLoginItemSettings({ openAtLogin: true })` so it starts automatically on login. To disable, go to **System Settings → General → Login Items** and remove *ClaudeUsage*.

## How the 5-hour window is calculated

The window start is the timestamp of the first activity after any ≥5-hour idle gap. All events within `[start, start+5h)` belong to the current window. If `now ≥ start+5h`, the window has reset — the donut shows "No active window" until new Claude Code activity arrives.

This matches the [ccusage](https://github.com/ryoppippi/ccusage) heuristic and is an approximation of Anthropic's actual server-side counter. If the donut disagrees with Claude Code's own usage indicator, the heuristic may need adjustment.

## JSONL file locations read

- `~/.claude/projects/**/*.jsonl` (legacy, pre-v1.0.30)
- `~/.config/claude/projects/**/*.jsonl` (v1.0.30+)

## Refreshing

The app re-scans every 60 seconds automatically, or immediately when you click **↻ Refresh** in the dropdown. It also refreshes each time you click the tray icon.
