# FORGE Daily Routines widget (Claude app, iPhone/iPad)

The source of the Claude iPhone widget that shows Daily Hips and Daily Posture.
It reads the public `forge-status` Supabase function (`supabase/functions/forge-status`), which must be deployed with Verify JWT off before the widget is added.

- `widget.js`, `widget.json`: the widget itself (published as a Claude artifact).
- `look.json`: the chosen look ("Twin rings").
- `replies.json`: a sample reply of `forge-status`, used by the widget checker in place of the network. Never published.

To change it, ask Claude in the chat that made it (or with the artifact link), using the iphone-widget-builder skill.
