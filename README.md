# Crack the verse

A Bible verse party game. The big screen shows the first letters, and each team buzzes in from a phone.

- `/host` is the big screen. It shows the QR code.
- `/` is where phones can type the game code, if they don't scan.
- To change the verses, edit `public/verses.js`.

Run it on a computer: `npm install`, then `npm start`, then open http://localhost:3000/host

On Render: New > Blueprint, pick this repository, then Apply. `render.yaml` holds the settings.

Games live in memory only. Nothing about the players is stored.
