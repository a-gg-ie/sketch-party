const test = require("node:test");
const assert = require("node:assert");
const {
  createGame, addPlayer, removePlayer, startGame, startTurn,
  submitGuess, isTurnOver, maskWord,
} = require("../game");

const first = () => 0; // fake random: always picks the first word

function setup(n = 3, opts = {}) {
  const game = createGame({ rounds: 2, turnSeconds: 60, ...opts });
  for (let i = 0; i < n; i++) addPlayer(game, "p" + i, "Player" + i);
  return game;
}

function score(game, id) {
  return game.players.find((p) => p.id === id).score;
}

test("cannot start with fewer than 2 players", () => {
  const game = setup(1);
  assert.equal(startGame(game, 0, first), false);
  assert.equal(game.phase, "lobby");
});

test("starting picks the first drawer and a word", () => {
  const game = setup();
  assert.equal(startGame(game, 0, first), true);
  assert.equal(game.phase, "drawing");
  assert.equal(game.drawerId, "p0");
  assert.ok(game.word);
});

test("drawer cannot guess", () => {
  const game = setup();
  startGame(game, 0, first);
  assert.equal(submitGuess(game, "p0", game.word, 0).result, "ignored");
});

test("wrong guess gives no points", () => {
  const game = setup();
  startGame(game, 0, first);
  assert.equal(submitGuess(game, "p1", "zzzz", 0).result, "wrong");
  assert.equal(score(game, "p1"), 0);
});

test("correct guess scores guesser and drawer, ignoring case and spaces", () => {
  const game = setup();
  startGame(game, 0, first);
  const res = submitGuess(game, "p1", "  " + game.word.toUpperCase() + " ", 0);
  assert.equal(res.result, "correct");
  assert.equal(res.points, 500);
  assert.equal(score(game, "p1"), 500);
  assert.equal(score(game, "p0"), 50);
});

test("cannot score twice in one turn", () => {
  const game = setup();
  startGame(game, 0, first);
  submitGuess(game, "p1", game.word, 0);
  assert.equal(submitGuess(game, "p1", game.word, 0).result, "ignored");
  assert.equal(score(game, "p1"), 500);
});

test("faster guesses score more", () => {
  const game = setup();
  startGame(game, 0, first);
  const fast = submitGuess(game, "p1", game.word, 5000).points;   // 5s in
  const slow = submitGuess(game, "p2", game.word, 50000).points;  // 50s in
  assert.ok(fast > slow);
});

test("turn ends when everyone has guessed", () => {
  const game = setup();
  startGame(game, 0, first);
  submitGuess(game, "p1", game.word, 1000);
  assert.equal(isTurnOver(game, 1000), false);
  submitGuess(game, "p2", game.word, 2000);
  assert.equal(isTurnOver(game, 2000), true);
});

test("turn ends when time runs out", () => {
  const game = setup();
  startGame(game, 0, first);
  assert.equal(isTurnOver(game, 59000), false);
  assert.equal(isTurnOver(game, 60000), true);
});

test("each player draws once per round, then game is over", () => {
  const game = setup(3, { rounds: 1 });
  startGame(game, 0, first);
  const drawers = [game.drawerId];
  while (startTurn(game, 0, first)) drawers.push(game.drawerId);
  assert.deepEqual(drawers, ["p0", "p1", "p2"]);
  assert.equal(game.phase, "gameOver");
});

test("players who left are skipped in the drawing order", () => {
  const game = setup(3, { rounds: 1 });
  startGame(game, 0, first);
  removePlayer(game, "p1");
  startTurn(game, 0, first);
  assert.equal(game.drawerId, "p2");
});

test("turn ends if the drawer leaves", () => {
  const game = setup();
  startGame(game, 0, first);
  removePlayer(game, "p0");
  assert.equal(isTurnOver(game, 1000), true);
});

test("maskWord hides letters but keeps spaces", () => {
  assert.equal(maskWord("cat"), "_ _ _");
  assert.equal(maskWord("ice cream"), "_ _ _   _ _ _ _ _");
});