const { pickWord } = require("./words");

const GUESSER_BASE = 100;   // points for any correct guess
const GUESSER_BONUS = 400;  // extra points, scaled by time left
const DRAWER_POINTS = 50;   // drawer earns this per correct guesser

function createGame({ rounds = 3, turnSeconds = 60 } = {}) {
  return {
    phase: "lobby", // lobby | drawing | turnEnd | gameOver
    rounds,
    turnSeconds,
    players: [],    // { id, name, score }
    queue: [],      // upcoming drawer ids
    drawerId: null,
    word: null,
    turnStartedAt: 0, // ms
    guessed: new Set(),
  };
}

function addPlayer(game, id, name) {
  if (game.players.some((p) => p.id === id)) return;
  game.players.push({ id, name, score: 0 });
}

function removePlayer(game, id) {
  game.players = game.players.filter((p) => p.id !== id);
  game.guessed.delete(id);
}

function startGame(game, now, random = Math.random) {
  if (game.phase !== "lobby" && game.phase !== "gameOver") return false;
  if (game.players.length < 2) return false;
  game.players.forEach((p) => (p.score = 0));
  game.queue = [];
  for (let r = 0; r < game.rounds; r++) {
    game.players.forEach((p) => game.queue.push(p.id));
  }
  return startTurn(game, now, random);
}

// Moves to the next drawer. Returns false when the game is over.
function startTurn(game, now, random = Math.random) {
  while (game.players.length >= 2 && game.queue.length > 0) {
    const id = game.queue.shift();
    if (game.players.some((p) => p.id === id)) { // skip players who left
      game.drawerId = id;
      game.word = pickWord(random);
      game.phase = "drawing";
      game.turnStartedAt = now;
      game.guessed = new Set();
      return true;
    }
  }
  game.phase = "gameOver";
  game.drawerId = null;
  game.word = null;
  return false;
}

function timeLeft(game, now) {
  return Math.max(0, game.turnSeconds - (now - game.turnStartedAt) / 1000);
}

function normalize(text) {
  return String(text || "").trim().toLowerCase().replace(/\s+/g, " ");
}

function submitGuess(game, id, text, now) {
  if (game.phase !== "drawing") return { result: "ignored" };
  if (id === game.drawerId || game.guessed.has(id)) return { result: "ignored" };
  const player = game.players.find((p) => p.id === id);
  if (!player) return { result: "ignored" };

  if (normalize(text) !== normalize(game.word)) return { result: "wrong" };

  const fraction = timeLeft(game, now) / game.turnSeconds;
  const points = GUESSER_BASE + Math.round(GUESSER_BONUS * fraction);
  player.score += points;
  game.guessed.add(id);

  const drawer = game.players.find((p) => p.id === game.drawerId);
  if (drawer) drawer.score += DRAWER_POINTS;

  return { result: "correct", points };
}

function isTurnOver(game, now) {
  if (game.phase !== "drawing") return false;
  if (!game.players.some((p) => p.id === game.drawerId)) return true; // drawer left
  if (timeLeft(game, now) <= 0) return true;
  const guessers = game.players.filter((p) => p.id !== game.drawerId);
  return guessers.every((p) => game.guessed.has(p.id));
}

function endTurn(game) {
  game.phase = "turnEnd";
  return { word: game.word };
}

// "ice cream" -> "_ _ _   _ _ _ _ _"
function maskWord(word) {
  return word.split("").map((c) => (c === " " ? " " : "_")).join(" ");
}

function scoreboard(game) {
  return [...game.players].sort((a, b) => b.score - a.score);
}

module.exports = {
  createGame, addPlayer, removePlayer, startGame, startTurn,
  submitGuess, isTurnOver, endTurn, timeLeft, maskWord, scoreboard,
};