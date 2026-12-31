# StrangerSounds

Four people take turns making one song. This is a standalone Next.js App Router project with TypeScript, Better Auth, SQLite, Zustand, Tone.js, Web Audio and Tailwind. It runs independently of ChatGPT. No scale restrictions are applied.

## Start locally

Use Node 24.15 or newer in the Node 24 line. Tested with 24.24.0. Open a terminal in the folder containing package.json.

```sh
npm ci
npm run setup
npm run dev
```

Open http://localhost:3000. Use localhost consistently, including the port in BETTER_AUTH_URL. Setup generates a random secret in .env.local and creates the database in data/studio.sqlite. Rerunning setup keeps your existing accounts. Keep the data directory and .env.local private.

Visitors can try the instrument pads, the interactive tutorial and the solo studio without registering. Play with others opens registration. The sign-in button is for returning players. Email/password works locally without external services. Without a mail provider, registration does not prove ownership of an address and there is no password recovery. Configure mail before inviting strangers.

## Game rules

- Matchmaking resumes your active turn or assigns a random available instrument on an eligible song. It fills the most complete songs first and breaks ties by age.
- Each song has four bars at 120 BPM. Four different accounts must each lock a part. If four people queue at once, they can start four separate songs. For a single-song playtest, wait for each submission before the next person joins.
- Tap a cell to add or erase. Drag horizontally to draw. Tap a sound or pitch label to audition. Octave controls change the visible pitch range. Mute and solo affect only your mix. Space toggles playback. Copy and paste work on the selected track and bar.
- Drafts save after a short delay. A reservation expires after about 15 minutes without activity. Expired drafts become inaccessible and are cleaned up on matchmaking. Leave discards a draft. Submit permanently locks the notes and sound.
- My bands holds the 80 most recent songs. Later parts stay hidden until completion. Play in order adds one instrument per loop. A completed song link can be opened by another signed-in player. WAV export renders one pass of your current mix. Solo work stays in the browser and does not migrate between origins.
- The default kit uses individual TR-808 samples. Pedal hat and tambourine are stylized substitutions. Bass and upright piano use multisamples transposed to the requested pitch. Alternate electronic presets and the synth use real-time synthesis. See public/credits.txt for credits and source links. Keep the credits with distributions.

## Optional services

Restart the server after editing .env.local. Use the same origin for the browser, the identity provider and the server.

**Google.** Create a web OAuth client. Add http://localhost:3000/api/auth/callback/google for development and your HTTPS origin followed by /api/auth/callback/google for production. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET. The button appears when both are set. Use the same sign-in method each time. Automatic account linking is disabled.

**Mail.** Set RESEND_API_KEY and MAIL_FROM to a Resend key and a sender on a verified domain. This enables address verification, password reset and opt-in completion emails for verified players. My bands has a subscription toggle. The fourth player's submission triggers a best-effort alert to the other subscribers. Mail failures do not undo a song. There is no delivery retry queue. Browser alerts require permission, a supported browser and an open page. The inbox refreshes every 30 seconds and on focus.

## Deploy the standalone app

Run one Node service with a persistent writable data directory. The SQLite file must survive reboots and deployments. A read-only or ephemeral serverless filesystem will lose data. No existing ChatGPT-hosted accounts or songs are imported.

1. Configure BETTER_AUTH_URL to exactly your public HTTPS origin, with no path. Set a stable secret with at least 32 random bytes. Generate it once with `node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"`. Keep secrets in the host's environment.
2. Run npm ci, npm run setup, npm run build and npm start. Mount the persistent volume before running setup. Back up SQLite consistently, including pending WAL writes. Route traffic through HTTPS and configure the proxy to replace forwarded client IP headers.
3. With Docker, build with `docker build -t strangersounds .`. Set production variables in a private file outside the image. Use `docker run --env-file /path/to/production.env -v strangersounds-data:/app/data -p 3000:3000 strangersounds`. Put the container behind HTTPS. Docker is an optional deployment recipe and was not tested in this workspace.
4. Verify the callback URLs and email delivery before opening registration. Review privacy, artist credits, ownership, reuse and takedown terms with the intended audience before a public launch. This project includes no legal agreement.

## Moderation

The band endpoint checks sessions, turn ownership, revisions, timing, note bounds and overlap. Per-account limits cover matching, submission, reporting and overall traffic. Submitted parts can be reported by other players. Reports are reviewed manually on the server. Keep operator access restricted.

```sh
node scripts/moderate.mjs list
node scripts/moderate.mjs hide ROOM_ID
node scripts/moderate.mjs restore ROOM_ID
node scripts/moderate.mjs block USER_ID
node scripts/moderate.mjs unblock USER_ID
```

Hiding removes the song from matching, listening and history. Blocking denies band actions. Both release affected unsubmitted drafts. Restoring does not restore released drafts. For public use, monitor reports and add proxy-level traffic controls.

## Checks

Run npm test for the in-memory rules suite. After npm run build, run npm run integration with port 3145 unused. The integration test starts a production server with a disposable database, registers four independent accounts and exercises the full API handoff. External email is disabled for this test. Never set SS_TEST_DB in production.

For a human playtest, use a fresh shared test deployment. Have four people register separately. Player one submits before player two matches, and so on. Record time to first note, whether each player found Submit without instructions, whether earlier players could hear later drafts, and whether the first player received the reveal. Have all four return, play in order and export. Repeat on a phone. No human cohort or load test has been run yet.
