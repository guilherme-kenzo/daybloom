# Living stories service

This optional single-workspace service makes all character decisions on a Linux host. The desktop and Android clients only contact the configured sync origin over HTTPS. They keep working as planners if the village host, Ollama or OpenRouter is unavailable. Ask Pip and its permissions are independent.

## The path of a turn

1. A visible, synced client sends the farm identity, turn, clock, weather, places, current chapter, crop counts, relationships and legal jobs. Movement within a job is animation. An idle foreground window continues playing. A closed or backgrounded client starts no new scenes.
2. The server reads the acting character's `souls/<name>/SOUL.md` for every decision. [Ollama embeddings](https://docs.ollama.com/api/embed) run on loopback with [EmbeddingGemma](https://ollama.com/library/embeddinggemma). A cosine search over the actor's past in this farm takes the two most recent events and fills the remaining places with semantic matches, up to five. The query includes the current speaker, words and location when applicable. Embeddings are 768-dimensional, quantized for storage, and searched in bounded batches. Changing the embedder requires reindexing the archive.
3. [Inkling 2 Mini](https://openrouter.ai/thinkingmachines/inkling-2-mini) receives that perspective and a restricted set of [functions](https://openrouter.ai/docs/guides/features/tool-calling). A meeting gives the other character a reply. On other turns a rotating neighbor can contribute to the long table or correspond with another resident. Each response requires its own call. No planner text, task logs, chat history, Codex credentials, shell or MCP tools are part of the model interface.
4. The service persists each valid choice. A second device reuses the same farm and turn. The client checks action names and participants again and executes only game code, including all prices, quest gates and rewards. A lost response after a saved decision is safe to retry. An interruption between the provider charging for a call and the server saving it can still incur a repeat charge.
5. The completed job produces a durable receipt in the synchronized farm. Confirmation stores all participants' memories and the outcome in one SQLite transaction. Recording an already confirmed receipt has no effect. The next paid scene waits for sync. The archive can be read in **Farm journal → Neighbors**. An exported planner backup contains the current scene and receipt only. Back up the server separately.

## Install for one workspace

Use Python 3.11 or newer with the dependencies in `requirements.txt` and Ollama serving on local port 11434. The included systemd units use the system Python. Adjust the interpreter if using a virtual environment. Run from this directory on the Linux host.

```sh
umask 077
ollama pull embeddinggemma
python3 -m unittest discover
install -d -m700 ~/.config/daybloom-village ~/.local/lib/daybloom-village ~/.config/systemd/user
cp -R souls director.py server.py memory.py backup.py ~/.local/lib/daybloom-village/
cp daybloom-village*.service daybloom-village-backup.timer ~/.config/systemd/user/
```

Create `~/.config/daybloom-village/openrouter.env` with only `OPENROUTER_API_KEY`. Keep both environment files private with mode 0600. On the machine that holds the sync connection file, pipe that file into `python3 derive.py`. Transfer only its output through a private pipe into the Linux host's `~/.config/daybloom-village/service.env`. Never print or commit this output. Rotating the sync token requires regenerating these values and restarting the service.

Include the following settings in **service.env** in addition to the two derived values.

| Variable | Purpose |
| --- | --- |
| VILLAGE_BIND | Private IPv4 address of the model host |
| VILLAGE_PROXY | Only accepted TCP peer, the HTTPS reverse proxy's private IPv4 address |
| PORT | Optional private listener port, default 4751 |
| DAILY_CALLS | Optional hard limit on attempted model calls per UTC day, default 1800 |

Use an encrypted private network between hosts. Keep the listener off public interfaces. Install `village.caddy.example` as `routes/village.caddy` next to the sync server's Caddyfile. Set `VILLAGE_UPSTREAM` in Caddy's environment to the private host and port. Validate the Caddyfile and reload. Existing sync paths keep going directly to the Rust server. Use a dedicated high-entropy sync token. Native clients derive a separate bearer credential with SHA-256 over the UTF-8 string `daybloom-village-v1:<workspace UUID>:<token>`.

```sh
systemctl --user daemon-reload
systemctl --user enable --now daybloom-village.service daybloom-village-backup.timer
systemctl --user start daybloom-village-backup.service
```

Use a persistent user manager on an unattended host. The service makes no scheduled model calls. Usage counts include invalid attempts and retries. The reported USD total only includes costs returned by the provider. A call limit is not a dollar limit.

## Testing and recovery

Run `python3 -m unittest discover -s village-server` at the repository root for offline tests. The opt-in `DAYBLOOM_LIVE_CONNECTION=/path/to/sync-connection.json npx tsx scripts/check-village.ts` uses paid calls for three synthetic turns through the actual HTTPS proxy. It writes a separate village history and never writes the planner.

The database is `~/.local/share/daybloom-village/village.sqlite`. The backup timer keeps two daily local snapshots named `latest.sqlite` and `previous.sqlite`. Keep an encrypted copy elsewhere for disk failure. To restore, pause the farm, stop the service, preserve the current database and any WAL/SHM companions in a separate directory, copy the verified snapshot as `village.sqlite` with mode 0600, and restart. Check the last turn against the workspace before resuming. Never delete a pending receipt to make an inconsistent restore look successful.
