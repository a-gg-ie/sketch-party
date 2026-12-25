const express = require("express");
const http = require("http");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static("public"));

// code -> { code, players: Map(socketId -> {id, name}), strokes: [] }
const rooms = new Map();

// No 0/O or 1/I, so codes are easy to read aloud
const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ";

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

function playerList(room) {
  return [...room.players.values()];
}

function joinRoom(socket, room, name) {
  room.players.set(socket.id, { id: socket.id, name });
  socket.data.code = room.code;
  socket.join(room.code);
  io.to(room.code).emit("players", playerList(room));
  socket.emit("history", room.strokes);
}

function leaveRoom(socket) {
  const code = socket.data.code;
  const room = rooms.get(code);
  if (!room) return;
  room.players.delete(socket.id);
  socket.leave(code);
  socket.data.code = null;
  if (room.players.size === 0) {
    rooms.delete(code); // empty rooms are removed so memory doesn't grow
  } else {
    io.to(code).emit("players", playerList(room));
  }
}

io.on("connection", (socket) => {
  console.log("connected:", socket.id);

  socket.on("create_room", ({ name } = {}, ack) => {
    if (typeof ack !== "function") return;
    if (socket.data.code) return ack({ ok: false, error: "Already in a room" });
    const room = { code: makeCode(), players: new Map(), strokes: [] };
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

  socket.on("stroke", (segment) => {
    const room = rooms.get(socket.data.code);
    if (!room) return;
    room.strokes.push(segment);
    socket.to(room.code).emit("stroke", segment); // everyone in the room except sender
  });

  socket.on("clear", () => {
    const room = rooms.get(socket.data.code);
    if (!room) return;
    room.strokes.length = 0;
    socket.to(room.code).emit("clear");
  });

  socket.on("disconnect", () => {
    console.log("disconnected:", socket.id);
    leaveRoom(socket);
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Listening on http://localhost:${PORT}`));