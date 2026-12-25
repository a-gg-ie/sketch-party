const socket = io();

const lobby = document.getElementById("lobby");
const game = document.getElementById("game");
const nameInput = document.getElementById("name");
const codeInput = document.getElementById("code");
const errorEl = document.getElementById("error");
const roomCodeEl = document.getElementById("roomCode");
const playersEl = document.getElementById("players");

const canvas = document.getElementById("board");
const ctx = canvas.getContext("2d");
const colorInput = document.getElementById("color");
const sizeInput = document.getElementById("size");

let inRoom = false;

// ----- Lobby -----
function enterRoom(code) {
  inRoom = true;
  roomCodeEl.textContent = code;
  lobby.classList.add("hidden");
  game.classList.remove("hidden");
}

function request(event, payload) {
  socket.emit(event, payload, (res) => {
    if (!res.ok) {
      errorEl.textContent = res.error;
      return;
    }
    errorEl.textContent = "";
    enterRoom(res.code);
  });
}

document.getElementById("create").addEventListener("click", () => {
  request("create_room", { name: nameInput.value });
});

document.getElementById("join").addEventListener("click", () => {
  request("join_room", { name: nameInput.value, code: codeInput.value });
});

// If the connection drops and comes back, the server has forgotten us.
// Reloading sends the player back to the lobby cleanly.
socket.on("connect", () => {
  if (inRoom) location.reload();
});

socket.on("players", (list) => {
  playersEl.innerHTML = "";
  list.forEach((p) => {
    const li = document.createElement("li");
    li.textContent = p.name + (p.id === socket.id ? " (you)" : "");
    playersEl.appendChild(li);
  });
});

// ----- Drawing -----
let drawing = false;
let last = null;

// Mouse/touch position as a fraction of the canvas (0..1)
function getPos(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - rect.left) / rect.width,
    y: (e.clientY - rect.top) / rect.height,
  };
}

function drawLine(from, to, color, size) {
  ctx.strokeStyle = color;
  ctx.lineWidth = size;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(from.x * canvas.width, from.y * canvas.height);
  ctx.lineTo(to.x * canvas.width, to.y * canvas.height);
  ctx.stroke();
}

function clearBoard() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
}

// Draw locally AND tell the server
function drawSegment(from, to) {
  const segment = {
    from,
    to,
    color: colorInput.value,
    size: Number(sizeInput.value),
  };
  drawLine(segment.from, segment.to, segment.color, segment.size);
  socket.emit("stroke", segment);
}

canvas.addEventListener("pointerdown", (e) => {
  drawing = true;
  canvas.setPointerCapture(e.pointerId);
  last = getPos(e);
  drawSegment(last, last); // a click without moving draws a dot
});

canvas.addEventListener("pointermove", (e) => {
  if (!drawing) return;
  const pos = getPos(e);
  drawSegment(last, pos);
  last = pos;
});

function stopDrawing() {
  drawing = false;
  last = null;
}
canvas.addEventListener("pointerup", stopDrawing);
canvas.addEventListener("pointercancel", stopDrawing);

document.getElementById("clear").addEventListener("click", () => {
  clearBoard();
  socket.emit("clear");
});

// ----- Messages from the server -----
socket.on("stroke", (s) => drawLine(s.from, s.to, s.color, s.size));
socket.on("clear", clearBoard);
socket.on("history", (list) => {
  clearBoard();
  list.forEach((s) => drawLine(s.from, s.to, s.color, s.size));
});