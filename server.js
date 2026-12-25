const express = require("express");
const http = require("http");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static("public"));

const strokes = []; // every segment drawn so far

io.on("connection", (socket) => {
  console.log("connected:", socket.id);

  // Send the existing drawing to the newcomer
  socket.emit("history", strokes);

  socket.on("stroke", (segment) => {
    strokes.push(segment);
    socket.broadcast.emit("stroke", segment); // everyone except the sender
  });

  socket.on("clear", () => {
    strokes.length = 0;
    socket.broadcast.emit("clear");
  });

  socket.on("disconnect", () => console.log("disconnected:", socket.id));
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Listening on http://localhost:${PORT}`));