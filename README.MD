# Sketch Party

![tests](https://github.com/a-gg-ie/sketch-party/actions/workflows/tests.yml/badge.svg)

A real-time multiplayer drawing and guessing game. Create a room, share the 4-letter code, and take turns drawing a secret word while everyone else races to guess it.

**Play it live: [http://sketch-party-mixh.onrender.com/](http://sketch-party-mixh.onrender.com/)** (free hosting, so the first load can take up to a minute to wake up)

![demo](docs/demo.gif)

## Features

- Private rooms with shareable codes, so several games can run at once
- Live drawing sync with touch and mouse support
- Turn system with a countdown, a hidden word and a masked hint for guessers
- Guess chat with speed-based scoring (earlier guesses earn more)
- Undo and clear for the drawer
- Join and leave handling, including when the drawer disconnects mid-turn

## How it works

- **Server is authoritative.** Clients only send input. The server decides who can draw, checks every guess and sends each player only what they are allowed to see. The secret word is sent to the drawer alone.
- **Pure game logic.** Turn order, scoring and win conditions live in `game.js` with no sockets or timers. Time and randomness are passed in, so the rules are fully unit tested.
- **Input validation.** `validate.js` checks every stroke the server receives (types, ranges, hex colors) and rebuilds a clean object. Segments per room and chat message rate are capped.
- **Resolution independent drawing.** Points are stored as fractions of the canvas (0 to 1), so drawings look the same on a phone and a monitor.
- **XSS-safe chat.** Names and messages are rendered with `textContent`, never `innerHTML`.

## Tech stack

Node.js, Express, Socket.IO, vanilla JavaScript and HTML canvas, Node's built-in test runner, GitHub Actions, Render.

## Run locally

Requires Node 20+.

```bash
git clone https://github.com/a-gg-ie/sketch-party.git
cd sketch-party
npm install
npm start
```

Open http://localhost:3000 in two or more tabs to play against yourself.

## Tests

```bash
npm test
```

Tests cover turn order, scoring, guess handling, players leaving mid-game and stroke validation, and run automatically on every push.

## Project structure

```
server.js      sockets, rooms and timers
game.js        pure game rules (tested)
validate.js    input validation (tested)
words.js       word list
public/        browser client (HTML, CSS, JS)
test/          unit tests
```

## Limitations and future work

- Room state lives in memory, so it runs as a single instance and restarts clear all rooms. Scaling out would need Redis and the Socket.IO Redis adapter.
- A dropped connection returns the player to the lobby. Rejoin-by-token support would fix this.
- More ideas: custom word lists, a hint system, a fill tool, and drawing in the air with hand tracking.