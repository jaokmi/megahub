as a student, im pretty lazy and so i asked antigravity to build a file sorter, to put my lecture notes/lesson materials into the right folders without me lifting a finger.
i also ask ai to generate html notes frequently, because i think they are the most visually appealing, and easy to read. then, another script helps to reorganise, and reformat if you desire, html ntoes into a style i like.
it then syncs all of the notes together, and they are all in a singular repository for you to view all your notes at once!

⚠️ Before You Use This With Your Own Notes

Replace the sample notes with yours: The notes/ folder currently holds my study guides so you can see how the Study Board and cross-links look. Delete them and drop your own .html notes into notes/, then run npm run index to rebuild notes-manifest.js from scratch.

Customize subject colors & course codes (optional): Subject tags (Mathematics, Data & ML, Text & Viz, Cloud) and course-code detection are tuned to my modules in scripts/scan-notes.mjs (classifyDomain and extractCourseCode). Update those rules to match your own classes—unmatched notes still work fine and fall back to "Study Guide".

Update hardcoded paths if you use helper scripts / sorters: Megahub itself uses 100% relative paths (safe anywhere and on GitHub Pages). However, if you create local .bat launchers or pair this with a file-sorter script (like semester-sorter), remember to change any C:\... paths to point to your own folders and Node.js location.

npm run index edits standard .html notes in-place: When you run npm run index, the script injects the shared theme (note-theme.css), ← Back to Megahub header, Wikipedia-style concept links, and backlinks footer into standard notes (wrapped in safe marker comments so re-running never duplicates them).

Have an interactive mini-game or custom <canvas> visualization? Megahub skips <canvas> pages and heavy custom scripts automatically—or add <!-- standalone-app --> anywhere in the file to guarantee it stays untouched.

Always keep backups before AI rewriting (note-polisher): If you use the included .agents/skills/note-polisher/SKILL.md skill to rewrite notes in plain English, it automatically saves the original file to .backups/ first (which is .gitignored so backups stay local).

No server required to browse: Just double-click index.html to view your board offline. You only need to run npm run index after adding or renaming .html files in notes/ (or run npm run serve if you want live reload while editing).
