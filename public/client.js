const socket = io();

const lobby = document.getElementById("lobby");
const game = document.getElementById("game");
const nameInput = document.getElementById("name");
const codeInput = document.getElementById("code");
const errorEl = document.getElementById("error");
const roomCodeEl = document.getElementById("roomCode");
const playersEl = document.getElementById("players");
const infoEl = document.getElementById("info");
const timerEl = document.getElementById("timer");
const startBtn = document.getElementById("start");
const toolbar = document.getElementById("toolbar");

const canvas = document.getElementById("board");
const ctx = canvas.getContext("2d");
const colorInput = document.getElementById("color");
const sizeInput = document.getElementById("size");
const messagesEl = document.getElementById("messages");
const chatForm = document.getElementById("chatForm");
const guessInput = document.getElementById("guess");

let inRoom = false;
let state = null;     // latest public state from the server
let myWord = null;    // only set if I am the drawer
let lastWord = null;  // revealed at the end of a turn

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

startBtn.addEventListener("click", () => socket.emit("start_game"));

// If the connection drops and comes back, the server has forgotten us.
socket.on("connect", () => {
    if (inRoom) location.reload();
});

// ----- Rendering the game state -----
function canDraw() {
    return !!state && state.phase === "drawing" && state.drawerId === socket.id;
}

function render() {
    if (!state) return;

    // Players and scores
    playersEl.innerHTML = "";
    state.players.forEach((p) => {
        const li = document.createElement("li");
        const isDrawer = p.id === state.drawerId && state.phase === "drawing";
        li.textContent =
            (isDrawer ? "✏️ " : "") + p.name + (p.id === socket.id ? " (you)" : "") + ": " + p.score;
        if (isDrawer) li.classList.add("drawer");
        playersEl.appendChild(li);
        // Drawer can't guess
        guessInput.disabled = canDraw();
        guessInput.placeholder = canDraw() ? "You're drawing!" : "Type your guess...";
    });

    // Banner text
    const me = state.hostId === socket.id;
    const drawer = state.players.find((p) => p.id === state.drawerId);
    let text = "";
    if (state.phase === "lobby") {
        text = me
            ? state.players.length < 2 ? "Waiting for at least 2 players..." : "Ready? Press Start."
            : "Waiting for the host to start...";
    } else if (state.phase === "drawing") {
        text = canDraw()
            ? "Draw: " + (myWord || "...")
            : (drawer ? drawer.name : "Someone") + " is drawing: " + state.hint;
    } else if (state.phase === "turnEnd") {
        text = "The word was: " + lastWord;
    } else if (state.phase === "gameOver") {
        const top = [...state.players].sort((a, b) => b.score - a.score)[0];
        text = "Game over! Winner: " + (top ? top.name : "nobody");
    }
    infoEl.textContent = text;
    if (state.phase !== "drawing") timerEl.textContent = "";

    // Start / play again button (host only)
    const showStart = me && (state.phase === "lobby" || state.phase === "gameOver");
    startBtn.classList.toggle("hidden", !showStart);
    startBtn.textContent = state.phase === "gameOver" ? "Play again" : "Start game";
    startBtn.disabled = state.players.length < 2;

    // Drawing tools only for the drawer
    toolbar.classList.toggle("hidden", !canDraw());
    canvas.style.cursor = canDraw() ? "crosshair" : "default";
}

socket.on("state", (s) => {
    state = s;
    if (s.phase !== "drawing") myWord = null;
    render();
});

socket.on("word", (w) => {
    myWord = w;
    render();
});

socket.on("turn_end", ({ word }) => {
  lastWord = word;
  addChat({ system: true, text: "The word was: " + word });
});

socket.on("tick", (seconds) => {
    timerEl.textContent = "⏱ " + seconds;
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
let strokeId = 0; // increases on every pointerdown, so undo removes one whole stroke
// Draw locally AND tell the server
function drawSegment(from, to) {
  const segment = {
    from,
    to,
    color: colorInput.value,
    size: Number(sizeInput.value),
    sid: strokeId,
  };
  drawLine(segment.from, segment.to, segment.color, segment.size);
  socket.emit("stroke", segment);
}
canvas.addEventListener("pointerdown", (e) => {
    if (!canDraw()) return;
    drawing = true;
    strokeId++;

    canvas.setPointerCapture(e.pointerId);
    last = getPos(e);
    drawSegment(last, last); // a click without moving draws a dot
});

canvas.addEventListener("pointermove", (e) => {
    if (!drawing) return;
    if (!canDraw()) { drawing = false; last = null; return; } // turn ended mid-stroke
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
    if (!canDraw()) return;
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
// ----- Chat and guessing -----
function addChat(msg) {
  const div = document.createElement("div");
  if (msg.system) {
    div.className = "system";
    div.textContent = msg.text;
  } else {
    if (msg.private) div.className = "private";
    div.textContent = msg.name + ": " + msg.text; // textContent, never innerHTML
  }
  messagesEl.appendChild(div);
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

socket.on("chat", addChat);

chatForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const text = guessInput.value.trim();
  if (!text) return;
  socket.emit("guess", text);
  guessInput.value = "";
});
document.getElementById("undo").addEventListener("click", () => {
  if (canDraw()) socket.emit("undo");
});