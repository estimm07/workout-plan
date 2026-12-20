# FORGE Daily Routines widget (Claude app, iPhone/iPad)

The source of the Claude iPhone widget for Daily Hips and Daily Posture. It shows today's moves of both routines as a checklist, and each tap ticks or unticks one move.
It talks to the public `forge-status` Supabase function (`supabase/functions/forge-status`), which must be deployed with Verify JWT off and the `FORGE_USER_ID` secret set before the widget is added: GET for the status (with `names` and `ticked` per routine), POST `{"routine", "day", "index", "value"}` for a tick, written straight into the `hips:<day>` / `posture:<day>` row.

The FORGE app keeps up with widget ticks: it re-reads today's and yesterday's routine days when it comes back on screen (and before Sync Now), and every tick in the app is merged into the fresh cloud copy of that day before it is saved. So the widget and the app can tick the same day in any order without losing a tick.

The function's move names (`HIP_NAMES`, `POSTURE_NAMES`) are a copy of the names in `index.html` and must follow `HIP_DAILY` / `POSTURE_DAILY` (append only). If a routine move is added or renamed in the app, update them in the function too and redeploy it.

- `widget.js`, `widget.json`: the widget itself (published as a Claude artifact).
- `look.json`: the chosen look ("Twin rings").
- `replies.json`: a sample reply of `forge-status`, used by the widget checker in place of the network. Never published.

To change it, ask Claude in the chat that made it (or with the artifact link), using the iphone-widget-builder skill.
