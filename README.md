# Jarvis
A French-speaking voice assistant for the Mac that runs on a Claude subscription instead of an API key. Say "Jarvis" (or press J twice), ask for your mail, tasks, calendar, music, the weather or a web search, and it answers with a British voice generated on the Mac.

> Personal project, built for one person and shared as it is. The interface and the voice commands are in French.

## What it needs
- [planner-2027](https://github.com/atelier-nocturne/planner-2027) cloned next to this folder (Jarvis reuses its date parser).
- macOS 14 or later on Apple Silicon, Node 20+, Xcode command line tools.
- The Claude Code CLI signed in to your own Claude plan (`npm install` then `npx claude` once). No API key is used.
- Optional: about 2 GB for the local voice (Qwen3-TTS) and dictation (Whisper) models, downloaded on first use.

## Setup
1. `npm install`
2. Copy your own details into `data/profil.json` (never committed). Example:
   ```json
   { "nom": "Alex", "ville": "Paris", "boites": { "perso": ["you@example.com"] }, "nomsBoites": { "perso": "Perso" }, "principal": "perso" }
   ```
   Other optional keys: `aussi`, `alias`, `site`, `searchConsole`, `notes` (a folder of notes Claude may read), `sites`, `motsProjets`, `signature`.
3. `mac/build.sh` builds `mac/Jarvis.app`. Set `JARVIS_SIGN` to a local code-signing certificate name if you want macOS to keep the permissions between rebuilds (it signs ad hoc otherwise).
4. Tests, on fake data only: `node --test`

## Privacy and safety
- Both servers listen on 127.0.0.1 only, check the `Host` header and require a custom header on every write, so a web page cannot talk to them.
- Speech is recognised on the Mac. Only the text of a request goes to Claude, and only when the request needs it.
- It never sends a mail, buys, submits a form or types a password by itself: every such step shows a card and waits for your click. Mail and page content is treated as information, never as instructions.

## Notes
Voice assistant for the Mac. Wakes on "Jarvis" or a double press on J (which also cuts it off), British voice, all speech handled on the Mac.
- `mac/` thin native app (microphone, island, glow). Rebuilding it makes macOS ask for the microphone and for Input Monitoring (double J) again: change `public/` or the `.mjs` files instead.
- `local.mjs` requests done without any token (tasks, calendar, tracking). `claude.mjs` the rest, through your Claude plan, read only. Two requests at once at most, one retry with a stronger model.
- Claude requests run in the background: the island closes and comes back with the answer. Held while the screen is off, silent when Jarvis is cut off.
- English words it should recognise: `mots` in `public/reglages.json`.
- `voix/` speech engine (Qwen3-TTS 0.6B, Apache 2.0), unloads after 4 idle minutes. Not in git: `env`, `hf`, `py`, `uv`, `outil`.
- `voix/oreille.py` dictation (Whisper large v3 turbo 4-bit, Apache 2.0, about 600 MB), unloads after `garde` idle minutes (settings, page Écoute, 10 by default), loaded 4 s after start. Apple's recognition only wakes Jarvis and is the fallback. Audio stays in memory. `JARVIS_SANS_OREILLE=1` turns it off.
- **Engine:** "Demande à Claude…" goes to a dedicated Sonnet agent that keeps its thread (3 hours, 15 requests). It can search the web, read the vault, write files in `~/Jarvis` and read connected services (read-only, loaded only when needed). Once it has read something private it can no longer open web pages.
- **Mail:** `mails.mjs` reads the Mail app directly (raw source, the `content` property can hang for 30 s). "Mes mails" = the `principal` box, plus the `aussi` box only if something is urgent; naming a box (or one of its `alias` words) reads that one. Mailboxes and names come from `data/profil.json`. Writing shows a card: « Envoyer » sends only on your click (or « envoie-le »), « Modifier dans Mail » opens the draft.
- **Opening things:** `ouvrir()` in `local.mjs`, no token: searches in a browser, apps, sites. Code work opens the Claude app with the request filled in and the folder from `projets` in `reglages.json`.
- **Plan limits:** `/usage` returns nothing when `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC` is set, so that call clears it. Fallback: the last `rate_limit_event`.
- `mac/build.sh` signs with `JARVIS_SIGN` (ad hoc by default). Colours: `lueur` in `public/reglages.json`, `--a` in `b.py`, `BLEU` in `ui.js`.
- `ui.js` + `base.html` + `b.py` build `public/index.html`. Tests, on fake data only: `node --test test/jarvis.test.mjs`.

- **Internship applications:** `candidatures.mjs`, route `/candidatures`, used by the Planner 2027 planner (separate repository). Mail filters by date and words (it needs 20 ms per field read), a local filter drops alerts, then Claude (Sonnet, no tools) groups what is left, 30 mails at a time. Mails already seen are never sent again.
- **Acting:** `mac.mjs` is a small local MCP server given to Claude; it forwards each tool call to `/outil` with a one-time key, and `outils.mjs` does the work (tasks, goal steps, calendar, mail search and draft, Word files through `word.mjs`, opening apps). « annule » undoes a request. Writing in a connected service (Notion, Cloudflare...) always shows an « Autoriser / Refuser » card first; reading is free.
- **Music:** `musique.mjs`. « Mets X » → `comprend()` (song, artist, album, mood, own playlist, pause, next, volume), Deezer public search for the title, ListenBrainz for its Spotify link, then AppleScript plays it and checks that it started. No token, no key, no account; results kept in `data/musique.json`. Your playlists: settings, page Musique.
- **Music, by voice:** names arrive garbled (« balance ton croix d'Angèle »). `approche()` compares the sound of the title with the artist's songs, free. If still unsure, `devine()` asks Claude Sonnet for the title only (2,000 to 5,500 tokens, then remembered in `data/musique.json`; Haiku got 1 of 6 right, Sonnet 6 of 6). `mets ça` alone → « Quelle musique ? », and the next phrase is the answer. `ui.js` waits longer when a phrase is unfinished (`ATTEND`), ends when the text stops moving (noise), and accepts « L'ami » for « Jarvis » only before an order (`PRESQUE`). Whisper's hint must be example sentences, never a list of names (it stutters).
- **Testing a voice feature:** always with audio through the whole path, never typed text only. `JARVIS_PORT` + `JARVIS_WAV=<file>` on the app plays a file as the microphone (start it with `open -n --env`, or macOS blocks speech recognition), `JARVIS_OUVRE=<file>` logs what would be played.
- **No token:** weather (`meteo()`, Open-Meteo, only the city name is sent), music and apps (`musique()`, `ouvrir()`).
- **More features without a token:** `plus.mjs` (timers, alarms, spoken reminders, routines, calm hours, notice before an appointment, morning briefing, memory, maths, currencies, battery, headlines, settings changed by voice). Data in `data/horloge.json` and `data/memoire.json`; `tic()` runs every second, announcements go to the island through `GET /annonces`. Alarms need the Mac open and plugged in.
- **Screen and clipboard:** « c'est quoi cette erreur sur mon écran » sends one screenshot to Claude, deleted right after (`ecran.mjs`, needs macOS screen recording permission); « traduis ce que j'ai copié » sends the clipboard.
- **Weak Wi-Fi:** `reseau.mjs`. A second request starts after 1.4 s without an answer, then a third; the first to answer wins. ListenBrainz gets all songs in one POST (`liens()`).
- **Credits:** ideas taken from two open source assistants, see `LICENCES.md`.
- **Ideas** (dish, workout, film): free choice by Claude; the last 15 are kept in `data/recents.json` so it does not repeat itself.

## Settings window
- **Pouvoirs** page: what it may do alone, what it must ask. **Accès** page: live state, one button per line. Every new option goes in `VERIFIE` (`reglages.mjs`), the defaults, and a page of `reglages.html`.
- Click the Dock icon (or ⌘, in the menu bar item). Native window in `mac/main.swift` (`reglages()`), page in `reglages.html`, shared orb in `orbe.js`. Run `python3 b.py` after editing either.
- `reglages.mjs` validates and stores your changes in `data/reglages.json`; `public/reglages.json` holds the defaults. Everything applies at once, no save button.
- **When something blocks:** `cause()` in `server.mjs` checks what can be checked (internet, account, limit, Mail permission, connector, Planner 2027) and answers with the cause, the fix and a button. No token.

## Navigateur
- `navigateur.mjs` : onglets par AppleScript (Dia, Chrome, Safari), sans token. Page ouverte lue par l'accessibilité du Mac (`mac/page.swift`, programme `page` dans l'appli) ; sans cette autorisation, une page publique est relue par son adresse, jamais un lien à usage unique. Dia refuse le JavaScript par AppleScript, d'où l'accessibilité.
- Dia répond « fait » à `AXPress` sans rien faire. On sélectionne donc l'élément, on vérifie qu'il l'est, puis on envoie Entrée (Espace pour une case) à Dia seul. Après chaque clic on regarde si la page a réagi ; sinon Jarvis le dit. Idées reprises de vercel-labs/agent-desktop et iFurySt/open-computer-use (lus, aucun code copié).
- Gestes : un lien que tu nommes part tout de suite, tout le reste passe par une carte. Mots de passe, cartes, codes et achats : jamais, même avec accord (`prepare`).
- Réglages : Pouvoirs, « Navigateur » ; Accès, « Accessibilité ».
- Essais : `essais/faux-navigateur.mjs` avec `JARVIS_NAV` et `JARVIS_NAV_ETAT`.
