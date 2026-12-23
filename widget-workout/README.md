# FORGE Workout widget (Claude app, iPhone/iPad)

The source of the Claude iPhone widget that runs the open workout: the current exercise, the set, the rest countdown and a **Done** button that logs the set. For the Lock Screen and the Home Screen; from the medium Home Screen size up it also has − / + for reps and undo.

It talks to the public `forge-workout` Supabase function (`supabase/functions/forge-workout`), which must be deployed with Verify JWT off and the `FORGE_USER_ID` secret set before the widget is added: GET for what to do now, POST `{"id", "ex", "s", "reps", "value", "at"}` to log (`true`) or undo (`false`) one set. FORGE publishes the open workout (`publishWorkout` in `index.html`), so the plan's logic stays in the app: a plan change needs no change here.

- `widget.js`, `widget.json`: the widget itself (published as a Claude artifact).
- `look.json`: the chosen look ("Gym wall timer").
- `replies.json`: a sample reply of `forge-workout`, used by the widget checker in place of the network. Never published.

To change it, ask Claude in the chat that made it (or with the artifact link), using the iphone-widget-builder skill.
