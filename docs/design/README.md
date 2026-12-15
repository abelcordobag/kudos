# Approved design: "Kudos by Taller"

These files are the approved design, copied unchanged. They are **references** for layout, copy, colors, type and states, not code: each screen is rebuilt with the app's Tailwind components and the tokens in `app/globals.css`.

- They do not render on their own. They load a `support.js` that is not part of the repository.
- Their numbers, levels, badges and quests are illustrative. In the app every number comes from a use-case, and levels and badges are not part of the MVP.
- Palette and fonts come from taller.ai's stylesheet: dark `#0A0C10`, cards `#14181F`, teal `#2BB7AC`, Taller red `#FF4040`; Michroma, DM Sans and Silkscreen.

| File | Screen | Applied by |
| --- | --- | --- |
| `welcome.dc.html` | Welcome page and player select (`/login`) | Work order "Apply the Kudos by Taller design to the welcome page, shell and Wall" |
| `wall.dc.html` | App shell and the Wall (`/`) | Same work order |
| `give-kudos.dc.html` | Give kudos dialog | Same work order |
| `profile.dc.html` | My profile | Work order "My profile: allowance, balances, kudos and requests" |
| `rewards.dc.html` | Rewards catalog | Work order "Rewards catalog with redeem flow" |
| `admin.dc.html` | Admin | Work order "Admin: approvals, rewards management and allowance setting" |
| `recap.dc.html` | Monthly recap | Work order "AI monthly recap with charts" |
