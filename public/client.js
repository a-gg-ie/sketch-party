const socket = io();
const statusEl = document.getElementById("status");
const canvas = document.getElementById("board");
const ctx = canvas.getContext("2d");
const colorInput = document.getElementById("color");
const sizeInput = document.getElementById("size");

socket.on("connect", () => {
  statusEl.textContent = "Connected as " + socket.id;
});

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