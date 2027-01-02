Oddband editor fixes for Studio 36 with the Oddband rebrand.
Stop the development server. Place the odd-fix directory next to package.json.
In the project terminal run
node odd-fix/install.mjs --apply
npm.cmd run dev

Omit --apply to preview the six source files. The installer checks matching sections and saves originals in a timestamped folder beside the project before writing. To undo, restore that backup over the project. No setup command or database migration is needed. Restart any other server processes using this code.

Changes
The editor logo takes the same save-aware route as Home in solo and multiplayer.
Autosave and status checks leave confirmation forms open. Explicit close, an accepted submission, a lock from another tab or genuine turn expiry can close the form.
Players one through three can leave an optional 200-character message for the next turn. Existing content checks apply. The current turn holder can see it, including a replacement if a turn expires. Avoid personal information. The existing SQLite directions field stores text with a prefix so a numeric message keeps leading zeros. Old numbered suggestions still display.
