const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const {
    createGame, addPlayer, removePlayer, startGame, startTurn,
    submitGuess, isTurnOver, endTurn, timeLeft, maskWord,
} = require("./game");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static("public"));

const ROUNDS = 3;
const TURN_SECONDS = 60;   // lower to 20 while testing
const BREAK_MS = 4000;     // pause between turns

// code -> { code, game, strokes, timer, breakTimer }
const rooms = new Map();

const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const { validateSegment } = require("./validate");
const MAX_SEGMENTS = 20000; // per drawing, so one client can't fill memory
function makeCode() {
    let code;
    do {
        code = Array.from({ length: 4 }, () =>
            LETTERS[Math.floor(Math.random() * LETTERS.length)]
        ).join("");
    } while (rooms.has(code));
    return code;
}

function cleanName(raw) {
    const name = String(raw || "").trim().slice(0, 16);
    return name || "Player";
}

// ----- What clients are allowed to see (never includes the word) -----
function publicState(room) {
    const g = room.game;
    return {
        phase: g.phase,
        hostId: g.players[0] ? g.players[0].id : null, // first player is the host
        drawerId: g.drawerId,
        hint: g.phase === "drawing" ? maskWord(g.word) : null,
        players: g.players.map((p) => ({ id: p.id, name: p.name, score: p.score })),
    };
}

function broadcastState(room) {
    io.to(room.code).emit("state", publicState(room));
}

// ----- Timers -----
function stopTimers(room) {
    clearInterval(room.timer);
    clearTimeout(room.breakTimer);
    room.timer = null;
    room.breakTimer = null;
}

function beginTurn(room) {
    const g = room.game;
    room.strokes.length = 0;
    io.to(room.code).emit("clear");
    broadcastState(room);
    if (g.phase !== "drawing") return; // game over

    io.to(g.drawerId).emit("word", g.word); // only the drawer gets the word
    io.to(room.code).emit("tick", g.turnSeconds);
    room.timer = setInterval(() => tick(room), 1000);
}

function tick(room) {
    const g = room.game;
    const now = Date.now();
    if (g.phase !== "drawing") return stopTimers(room);
    if (isTurnOver(g, now)) return finishTurn(room);
    io.to(room.code).emit("tick", Math.ceil(timeLeft(g, now)));
}

function finishTurn(room) {
    stopTimers(room);
    const { word } = endTurn(room.game);
    io.to(room.code).emit("turn_end", { word });
    broadcastState(room);
    room.breakTimer = setTimeout(() => {
        room.breakTimer = null;
        startTurn(room.game, Date.now());
        beginTurn(room);
    }, BREAK_MS);
}

function resetToLobby(room) {
    const g = room.game;
    stopTimers(room);
    g.phase = "lobby";
    g.drawerId = null;
    g.word = null;
    g.queue = [];
    room.strokes.length = 0;
    io.to(room.code).emit("clear");
}

// ----- Joining and leaving -----
function joinRoom(socket, room, name) {
    addPlayer(room.game, socket.id, name);
    socket.data.code = room.code;
    socket.join(room.code);
    io.to(room.code).emit("chat", { system: true, text: name + " joined" });
    broadcastState(room);
    socket.emit("history", room.strokes);
}

function leaveRoom(socket) {
    const code = socket.data.code;
    const room = rooms.get(code);
    if (!room) return;

    const leaving = room.game.players.find((p) => p.id === socket.id);
    const wasDrawer =
        room.game.phase === "drawing" && room.game.drawerId === socket.id;

    removePlayer(room.game, socket.id);
    socket.leave(code);
    socket.data.code = null;

    if (room.game.players.length === 0) {
        stopTimers(room);
        rooms.delete(code); // empty rooms are removed so memory doesn't grow
        return;
    }
    if (room.game.players.length < 2 && room.game.phase !== "lobby") {
        resetToLobby(room); // not enough players to continue
    }
    if (leaving) {
        io.to(code).emit("chat", {
            system: true,
            text: leaving.name + " left" + (wasDrawer ? " (they were drawing, so the turn ends)" : ""),
        });
    }
    broadcastState(room);
}

function canDraw(socket, room) {
    return room.game.phase === "drawing" && room.game.drawerId === socket.id;
}

io.on("connection", (socket) => {
    console.log("connected:", socket.id);

    socket.on("create_room", ({ name } = {}, ack) => {
        if (typeof ack !== "function") return;
        if (socket.data.code) return ack({ ok: false, error: "Already in a room" });
        const room = {
            code: makeCode(),
            game: createGame({ rounds: ROUNDS, turnSeconds: TURN_SECONDS }),
            strokes: [],
            timer: null,
            breakTimer: null,
        };
        rooms.set(room.code, room);
        joinRoom(socket, room, cleanName(name));
        ack({ ok: true, code: room.code });
    });

    socket.on("join_room", ({ name, code } = {}, ack) => {
        if (typeof ack !== "function") return;
        if (socket.data.code) return ack({ ok: false, error: "Already in a room" });
        const room = rooms.get(String(code || "").trim().toUpperCase());
        if (!room) return ack({ ok: false, error: "Room not found" });
        joinRoom(socket, room, cleanName(name));
        ack({ ok: true, code: room.code });
    });

    socket.on("start_game", () => {
        const room = rooms.get(socket.data.code);
        if (!room) return;
        const g = room.game;
        if (!g.players[0] || g.players[0].id !== socket.id) return; // host only
        if (!startGame(g, Date.now())) return; // needs 2+ players
        beginTurn(room);
    });

    socket.on("stroke", (raw) => {
        const room = rooms.get(socket.data.code);
        if (!room || !canDraw(socket, room)) return; // only the drawer
        if (room.strokes.length >= MAX_SEGMENTS) return;
        const segment = validateSegment(raw);
        if (!segment) return; // silently drop anything malformed
        room.strokes.push(segment);
        socket.to(room.code).emit("stroke", segment);
    });

    socket.on("clear", () => {
        const room = rooms.get(socket.data.code);
        if (!room || !canDraw(socket, room)) return;
        room.strokes.length = 0;
        socket.to(room.code).emit("clear");
    });
    socket.on("undo", () => {
        const room = rooms.get(socket.data.code);
        if (!room || !canDraw(socket, room) || room.strokes.length === 0) return;
        const lastSid = room.strokes[room.strokes.length - 1].sid;
        room.strokes = room.strokes.filter((s) => s.sid !== lastSid);
        io.to(room.code).emit("history", room.strokes); // everyone redraws
    });
    socket.on("guess", (raw) => {
        const room = rooms.get(socket.data.code);
        if (!room) return;

        // Simple rate limit: at most one message per 300 ms
        const now = Date.now();
        if (now - (socket.data.lastChat || 0) < 300) return;
        socket.data.lastChat = now;

        const text = String(raw || "").trim().slice(0, 60);
        if (!text) return;

        const g = room.game;
        const player = g.players.find((p) => p.id === socket.id);
        if (!player) return;

        // Outside a drawing turn it's just normal chat
        if (g.phase !== "drawing") {
            io.to(room.code).emit("chat", { name: player.name, text });
            return;
        }

        const { result, points } = submitGuess(g, socket.id, text, now);

        if (result === "correct") {
            // Announce the win but never the word itself
            io.to(room.code).emit("chat", {
                system: true,
                text: `${player.name} guessed the word! (+${points})`,
            });
            broadcastState(room); // updates scores
            if (isTurnOver(g, now)) finishTurn(room);
        } else if (result === "wrong") {
            io.to(room.code).emit("chat", { name: player.name, text });
        } else {
            // The drawer or someone who already guessed: they know the word,
            // so only people who also know it may see these messages.
            [g.drawerId, ...g.guessed].forEach((id) =>
                io.to(id).emit("chat", { name: player.name, text, private: true })
            );
        }
    });
    socket.on("disconnect", () => {
        console.log("disconnected:", socket.id);
        leaveRoom(socket);
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Listening on http://localhost:${PORT}`));