Oddband branding and Roboto font only

Stop the dev server. Put the entire odd-brand folder beside package.json in your project. Keep the files inside the folder together.
From PowerShell in the project folder, preview the file list with
node odd-brand/rename.mjs

Apply and start with
node odd-brand/rename.mjs --apply
npm.cmd run dev

The installer saves copies of changed originals in a timestamped Oddband-before folder beside your project. To undo, copy the backup contents over your project, then restart. The unused fonts can stay. After installation you can move odd-brand out of the project.
No dependency installation, database migration, new environment settings or worker needed.
