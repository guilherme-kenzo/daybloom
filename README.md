# Daybloom

Daybloom is a local-first desktop planner and a top-down farming RPG. Your work keeps Starling Farm growing. Play as Pip, explore the valley, and bring the night ferry home.

![Pip between the farmhouse, barn and first spring crops](docs/valley.png)

## Your first day

The first launch opens in the valley. Click the ripe carrots west of Pip to harvest them. Click the bare soil again to plant, then again to water. A blue dot marks watered soil. The quest in the upper left tracks what to do next. Open the journal to claim rewards.

| Control | Action |
| --- | --- |
| Click | Walk to a tile, use a tool or talk to a neighbor |
| WASD or arrows | Walk manually |
| E or Space | Interact nearby or reel in a fish |
| 1–7 | Interact, hoe, water, seeds, axe, pickaxe, rod |
| B | Open your pack to eat, choose seeds or place crafted items |
| J | Check the story, find neighbors, review skills or read your diary |
| M | Pick a destination to walk to or recall home |
| P | Toggle auto play outdoors |
| H / Esc | Open the field guide or pause and resume |
| Scroll | Zoom in or out |
| Tab | Return to the planner when no game window is open |

**Play valley** in the planner takes you back to your save. The app remembers which view you last used. Click the music note to tune the radio without leaving the valley.

### Life in Starling Valley

- Each season lasts seven game days. Crops grow after watered nights and yield extra in their favorite season. Rain waters outdoor beds. Sleep at home for a full refill of energy. If you stay out until midnight, you wake with 75% energy.
- Click resources to use the appropriate tool. Equip the axe or pickaxe to save energy, the rod to fish farther from shore, or the seed pouch to plant up to three tilled squares at once. Select the hoe to clear empty soil for lamps and sprinklers. Refill at the well or use the watering can at the river.
- Feed the barn one wheat per day. Pet the hens before collecting eggs. Buy cows for milk. Cook at home, sell goods at Bramble Market, visit Maple’s Bakery for breakfast and build permanent upgrades at Windfall Mill.
- Fish in the river or lake. Hit the green zone twice. Look for moon carp at dusk or when it rains. Gather six timber and four stone to repair the mine entrance, then search all five floors for fragments.
- Meet four neighbors, fulfill orders and give a gift each day. Ten friendship unlocks a benefit unique to each neighbor. The journal can lead you to them as their schedules change.
- Follow eight story chapters to restore the beacon. The farm stays playable after the festival. Load the ferry at the beacon for rotating deliveries, one shipment per day.

## Your planner

![The Today view at sunset](docs/today.png)

1. Select the flag to write today's goal or pick another date. The meter counts tasks finished today against today's total, including overdue work.
2. Press **⌘ N** to add a task. Use the menu at the end of a row to start it, reschedule it, duplicate it or delete it. Click the circle to finish it.
3. Switch to **Board** and drag cards between columns. **All tasks** includes undated tasks. **Upcoming** shows open tasks with future due dates.
4. Open **Farm journal** to review visits and trades, then spend coins on a barn cat, bees or a golden hen.
5. Press play in the sidebar to stream music. Select the station name to switch channels.

The first launch includes a few editable examples. **Settings → Remove examples** keeps tasks and goals you edited. **Settings** also has lighting options, animation controls, and JSON backup and restore.

| Shortcut | Action |
| --- | --- |
| ⌘ N | New task |
| ⌘ K | Search task titles and notes |
| ⌘ J | Ask Pip |
| ⌘ B | Toggle board and list |
| ⌘ \\ | Toggle the sidebar |
| Esc | Close a dialog or filter |

![Kanban board in daylight](docs/board.png)

## How the farm works

**Auto play in the valley** uses the same inventory, energy and beds you use when playing manually. Pip harvests, replants, waters, eats when tired, sells produce above five units of each crop, visits neighbors and gathers supplies. Walking or clicking takes control. Pip stops when the chores are done or supplies run low.

**While you plan, before your first input, after two minutes away from manual play or while the app is closed**, the idle farm earns coins and XP. It also waters and grows your planted crops every four cycles, preserving your backpack and in-game date. Each cycle includes watering, harvesting, feeding hens, a trade, a visit and new planting. Bea, Ollie and Maple take turns visiting. Progress continues across restarts by simulating elapsed time when you return.

| Event | Effect |
| --- | --- |
| Start a task for the first time | 5 XP, 10 energy and +0.25× speed |
| Finish a task for the first time | 25 XP, 15 coins, 30 energy, 3 seeds and +0.5× speed |
| Reach 100 more XP | Gain a level |
| Go two hours without progress | Weeds grow and speed falls to 0.5× |
| Go a full day without progress | The gate breaks and the farm waits for you |

Speed caps at 4×. Start or complete a fresh task to clear the weeds and fix the gate. Reopening a finished task does not earn a second reward. The planner's pause button freezes idle progress and wear, including while the app is closed. You can still play manually. Hiding the farm leaves the simulation running. Planner lighting follows local time by default. The valley has its own day and night cycle.

## Ask Pip

Daybloom launches the locally installed Codex CLI with your ChatGPT login. Run `codex login status` to check that the CLI is signed in. Use `codex login` if necessary. Daybloom removes the OpenAI and Codex API key environment variables from the child process.

Try “Move unfinished Personal tasks to Saturday and set Saturday's goal to Get the garden ready.” Review the proposed changes, then apply them together or discard them. Task edits go through the same validation and reward logic as manual edits. Closing the dialog ends the conversation.

- **Default mode** runs an ephemeral Codex session with user configuration, plugins, apps and shell tools disabled. Each request sends the workspace's task data including notes, project names, goals and recent dialog messages to Codex.
- **MCP & CLI** loads your existing Codex configuration for that conversation. Configure servers using the Codex CLI and check them with `codex mcp list`. The shell uses the read-only sandbox. Connected servers may have independent permissions and can perform external actions before you review local task changes. Enable this mode only with servers you trust.
- Connected mode uses `gpt-6.2-sol`, the subscription-compatible model tested on this Mac. Set `DAYBLOOM_CODEX_MODEL` in the app's launch environment to change it. The regular mode uses the CLI default.
- The app sends prompts over standard input and reads a structured response from its cache directory. The response file is removed after reading. There is no task server, local listening port or separate database process in the packaged app.

## Storage and radio

On macOS the desktop workspace lives in `~/Library/Application Support/com.daybloom.desktop/workspace.json`. Saves replace the file atomically and retain one previous copy, `workspace.previous.json`. The game saves after actions and periodically while walking. Version 0.2 opens older workspaces and adds the valley on first entry. Opening a new save in the old app can drop valley progress. Export a dated backup before making a large change. Treat backups as private plaintext files. A failed load leaves the original untouched and allows you to choose a backup.

Tasks, goals and the simulation work offline. The four radio streams and Codex require connectivity. Radio starts only when you press play. [FluxFM ChillHop](https://www.fluxfm.de/chillhop) is the default and describes its selection as handpicked. Other choices include [I Love Chillhop](https://ilovemusic.de/ilovechillhop), [laut.fm Lofi](https://laut.fm/lofi) and Stream Africa. Broadcasters control availability and track selection. Track provenance is not independently verified.

## Development

The frontend uses React, TypeScript and Vite. Tauri 2 hosts the system webview. Rust handles workspace files, native dialogs and the Codex subprocess. This build was tested on Apple silicon with Node 22.22, Rust 1.94 and the macOS command line tools.

```sh
npm ci
npm run desktop
```

Run `npm run package` to build `src-tauri/target/release/bundle/macos/Daybloom.app`. A local build is intended for your Mac. Distribution to others would require signing and notarization.

For browser development use `npm run dev`. It stores a separate workspace in browser local storage. The Codex bridge requires the desktop host.

### Checks

```sh
npm run build
npm test
npx playwright install chromium webkit
npm run test:ui
cargo clippy --manifest-path src-tauri/Cargo.toml --release --all-targets -- -D warnings
```

Optional live integration tests use your signed-in subscription with sample tasks. One also enables your configured MCP tools and requests a read-only shell command.

```sh
cargo test --manifest-path src-tauri/Cargo.toml --release -- --ignored --test-threads=1
```

The landscapes, radio cover, indoor scenes and valley sprite sheets are original generated artwork. The outdoor terrain, lighting and animation are drawn in Canvas. The planner sprites and app mark use the pixel patterns in `src/pixels.ts`. See `public/licenses` for bundled font and library notices.
