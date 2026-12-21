# Impostor 3D

A word party game for 3 to 12 friends: everyone gets the same secret word except the imposters.
Give one-word clues, call one more round if you're unsure, vote suspects out (they become ghosts),
and catch every imposter. It has an isometric 3D table with cartoon characters, voice chat, text chat
with emoji, and practice mode with bots.

It is built like the Mafia game: **the page goes on Netlify, and a small Node game server runs
wherever Mafia's server runs** (Render, Railway, etc.). Netlify can't run this kind of always-on server itself.

## What's in here

| File | What it is |
|---|---|
| `server.js` | The game server: rooms, login, live updates, voice chat connections |
| `public/game.js` | The game rules (used by the server, and by practice mode in the browser) |
| `public/index.html`, `app.js`, `style.css` | The page |
| `public/scene.js` | The 3D table, characters and sound effects |
| `public/config.js` | **Where the page finds the server**: edit this one |
| `netlify.toml` | Tells Netlify to publish the `public` folder |

## 1. Put the server online (same place as Mafia)

On Render (other hosts are similar):

1. New → **Web Service**, connect this folder's repo.
2. Build command: `npm install`. Start command: `npm start`.
3. Add an environment variable `ALLOWED_ORIGINS` set to your Netlify address, for example
   `https://your-site.netlify.app` (separate several with commas).
4. Deploy, then open `https://<your-server>/health`. It should say `ok`.

Free plans fall asleep when unused, so the first player may wait up to a minute while it wakes.
Games are kept in the server's memory: restarting the server ends any games in progress.

## 2. Put the page on Netlify

1. Open `public/config.js` and set your server's address:
   `window.IMPOSTOR_SERVER = 'https://<your-server>';`
2. Deploy the project to Netlify (drag the folder in, or connect the repo). `netlify.toml` already
   tells it to publish `public`.

## 3. Try it on your computer first (optional)

```
npm install
npm start
```
Then open http://localhost:3000. Leave `config.js` empty for this, since server.js serves the page itself.

## Logging in and getting back in

- **Create game**: your name and a password. You get a 6-character Game ID. Tap **Copy** to share a link.
- **Join game**: the Game ID, your name and a password.
- **Dropped out, reloaded, or switched phones?** Reloading puts you straight back in. On another
  device, choose Join game and type the same Game ID, name and password: you get your seat, role,
  clues and points back. A "Rejoin" button also appears on the start screen.

## Voice chat

Tap 🎤 at the top to join voice, and 🔈 to mute. Voice goes directly between players' browsers; the
server only introduces them. On some strict mobile or office networks browsers can't reach each other
directly. If voice doesn't connect for someone, add a TURN server in `config.js` (`window.IMPOSTOR_ICE`).

## Screens (phone first)

Everything fits on one phone screen, with no page scrolling:

- **Top bar:** the Game ID (tap to copy an invite link), players still in, 🎲 to show or hide the 3D table, 🔊 sound effects, and ☰ for the menu (invite, how to play, the host's New game and End game, leave).
- **Secret word:** a bar at the top, green with your word, or red if you're the imposter. Tap it to hide it if someone is looking over your shoulder.
- **3D table** with the characters.
- **Round grid:** players down the side, Round 1, Round 2, Round 3… across. When it's time to vote, tap a player's row.
- **Action bar:** the one thing to do now (give a clue, vote now or one more round, lock in your vote, guess, play again).
- **Chat bar** at the bottom, with the latest message, an unread count and the 🎤 voice button. Tap it to open the chat with emoji.

On a computer, chat stays open beside the game.
