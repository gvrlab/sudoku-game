"use strict";
// --- Sudoku UI logic (vanilla JS, no dependencies) -------------------------

const N = 9;
const MAX_MISTAKES = 3;

const boardEl = document.getElementById("board");
const numpadEl = document.getElementById("numpad");
const difficultyEl = document.getElementById("difficulty");
const timerEl = document.getElementById("timer");
const mistakesEl = document.getElementById("mistakes");
const newGameBtn = document.getElementById("new-game");
const undoBtn = document.getElementById("undo");
const hintBtn = document.getElementById("hint");
const notesToggleBtn = document.getElementById("notes-toggle");
const loadingEl = document.getElementById("loading");
const modalEl = document.getElementById("modal");
const modalTitle = document.getElementById("modal-title");
const modalBody = document.getElementById("modal-body");
const modalAction = document.getElementById("modal-action");

let puzzle = null, solution = null, given = null;
let board = null, notes = null;          // 9x9 grid of Set
let wrong = null;                        // Set of indices with wrong user values
let selected = null;                       // index 0..80
let notesMode = false;
let mistakes = 0;
let history = [];                          // stack of snapshot arrays
let timerStart = null, timerHandle = null;
let won = false, gameOver = false;

const cells = [];                          // DOM cell elements
const numpadBtns = [];                     // numpad 1..9

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const idx = (r, c) => r * 9 + c;
const rowOf = (i) => Math.floor(i / 9);
const colOf = (i) => i % 9;
const boxOf = (r, c) => Math.floor(r / 3) * 3 + Math.floor(c / 3);

function peers(i) {
  const r = rowOf(i), c = colOf(i);
  const set = new Set();
  for (let k = 0; k < 9; k++) {
    if (k !== c) set.add(r * 9 + k);
    if (k !== r) set.add(k * 9 + c);
  }
  const br = Math.floor(r / 3) * 3, bc = Math.floor(c / 3) * 3;
  for (let rr = br; rr < br + 3; rr++)
    for (let cc = bc; cc < bc + 3; cc++)
      if (rr !== r || cc !== c) set.add(rr * 9 + cc);
  return set;
}

function snapshot(i) {
  const r = rowOf(i), c = colOf(i);
  return { index: i, value: board[r][c], notes: new Set(notes[r][c]), wasWrong: wrong.has(i) };
}

// ---------------------------------------------------------------------------
// DOM construction
// ---------------------------------------------------------------------------
function buildBoard() {
  boardEl.innerHTML = "";
  cells.length = 0;
  for (let i = 0; i < 81; i++) {
    const r = rowOf(i), c = colOf(i);
    const el = document.createElement("div");
    el.className = "cell";
    el.dataset.i = i;
    el.addEventListener("mousedown", (e) => { e.preventDefault(); selectCell(i); });
    cells.push(el);
    boardEl.appendChild(el);
  }
}

function buildNumpad() {
  numpadEl.innerHTML = "";
  for (let n = 1; n <= 9; n++) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.innerHTML = `${n}<span class="rem"></span>`;
    btn.addEventListener("click", () => {
      if (selected !== null) inputNumber(n);
      boardEl.focus();
    });
    numpadBtns[n] = btn;
    numpadEl.appendChild(btn);
  }
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------
function computeConflicts() {
  const set = new Set();
  const scan = (group) => {
    const seen = new Map();
    for (const i of group) {
      const v = board[rowOf(i)][colOf(i)];
      if (!v) continue;
      if (seen.has(v)) { set.add(i); set.add(seen.get(v)); }
      else seen.set(v, i);
    }
  };
  for (let r = 0; r < 9; r++) { const g = []; for (let c = 0; c < 9; c++) g.push(r * 9 + c); scan(g); }
  for (let c = 0; c < 9; c++) { const g = []; for (let r = 0; r < 9; r++) g.push(r * 9 + c); scan(g); }
  for (let br = 0; br < 9; br += 3)
    for (let bc = 0; bc < 9; bc += 3) {
      const g = [];
      for (let r = br; r < br + 3; r++) for (let c = bc; c < bc + 3; c++) g.push(r * 9 + c);
      scan(g);
    }
  return set;
}

function notesHTML(set) {
  let html = '<div class="notes">';
  for (let n = 1; n <= 9; n++) {
    html += set.has(n) ? `<span>${n}</span>` : `<span class="empty"></span>`;
  }
  return html + "</div>";
}

function render() {
  const conflicts = computeConflicts();
  const selR = selected === null ? -1 : rowOf(selected);
  const selC = selected === null ? -1 : colOf(selected);
  const selBox = selected === null ? -1 : boxOf(selR, selC);
  const selVal = selected === null ? 0 : board[selR][selC];

  for (let i = 0; i < 81; i++) {
    const r = rowOf(i), c = colOf(i);
    const v = board[r][c];
    let cls = "cell";
    if (c === 2 || c === 5) cls += " bd-right";
    if (r === 2 || r === 5) cls += " bd-bottom";
    if (given[r][c]) cls += " given";
    if (!given[r][c] && (conflicts.has(i) || wrong.has(i))) cls += " error";
    if (selected !== null) {
      if (i === selected) cls += " selected";
      else {
        if (r === selR || c === selC || boxOf(r, c) === selBox) cls += " peer";
        if (selVal !== 0 && v === selVal) cls += " same";
      }
    }
    const cell = cells[i];
    cell.className = cls;
    if (v !== 0) cell.textContent = v;
    else if (notes[r][c].size > 0) cell.innerHTML = notesHTML(notes[r][c]);
    else cell.textContent = "";
  }
  updateNumpad();
}

function updateNumpad() {
  const counts = new Array(10).fill(0);
  for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) if (board[r][c]) counts[board[r][c]]++;
  for (let n = 1; n <= 9; n++) {
    const rem = 9 - counts[n];
    const remSpan = numpadBtns[n].querySelector(".rem");
    remSpan.textContent = rem > 0 ? rem : "";
    numpadBtns[n].classList.toggle("done", rem <= 0);
    numpadBtns[n].disabled = won || gameOver;
  }
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------
function selectCell(i) {
  if (won || gameOver) return;
  selected = i;
  boardEl.focus();
  render();
}

function moveSelection(dr, dc) {
  if (selected === null) selected = 0;
  let r = rowOf(selected) + dr;
  let c = colOf(selected) + dc;
  r = Math.max(0, Math.min(8, r));
  c = Math.max(0, Math.min(8, c));
  selected = idx(r, c);
  render();
}

function inputNumber(n) {
  if (won || gameOver) return;
  if (selected === null) return;
  const i = selected;
  const r = rowOf(i), c = colOf(i);
  if (given[r][c]) return;

  const snaps = [snapshot(i)];
  let wrongNow = false;

  if (notesMode) {
    if (board[r][c] !== 0) { return; }   // can't add notes to a filled cell
    if (notes[r][c].has(n)) notes[r][c].delete(n);
    else notes[r][c].add(n);
  } else {
    if (board[r][c] === n) {
      board[r][c] = 0;
      wrong.delete(i);
    } else {
      board[r][c] = n;
      notes[r][c].clear();
      if (solution[r][c] !== n) {
        wrongNow = true;
        wrong.add(i);
        mistakes++;
        updateMistakesUI();
      } else {
        wrong.delete(i);
        for (const pi of peers(i)) {
          const pr = rowOf(pi), pc = colOf(pi);
          if (board[pr][pc] === 0 && notes[pr][pc].has(n)) {
            snaps.push(snapshot(pi));
            notes[pr][pc].delete(n);
          }
        }
      }
    }
  }
  history.push(snaps);
  render();
  if (wrongNow && mistakes >= MAX_MISTAKES) { endGame(false); return; }
  checkWin();
}

function eraseCell(i) {
  if (won || gameOver) return;
  const r = rowOf(i), c = colOf(i);
  if (given[r][c]) return;
  if (board[r][c] === 0 && notes[r][c].size === 0) return;
  const before = snapshot(i);
  board[r][c] = 0;
  notes[r][c].clear();
  wrong.delete(i);
  if (selected !== i) selected = i;
  history.push([before]);
  render();
}

function giveHint() {
  if (won || gameOver) return;
  const empties = [];
  for (let i = 0; i < 81; i++) {
    const r = rowOf(i), c = colOf(i);
    if (board[r][c] === 0) empties.push(i);
  }
  if (empties.length === 0) return;
  const i = empties[Math.floor(Math.random() * empties.length)];
  const r = rowOf(i), c = colOf(i);
  const snaps = [snapshot(i)];
  board[r][c] = solution[r][c];
  given[r][c] = true;
  wrong.delete(i);
  notes[r][c].clear();
  for (const pi of peers(i)) {
    const pr = rowOf(pi), pc = colOf(pi);
    if (board[pr][pc] === 0 && notes[pr][pc].has(solution[r][c])) {
      snaps.push(snapshot(pi));
      notes[pr][pc].delete(solution[r][c]);
    }
  }
  history.push(snaps);
  selected = i;
  render();
  cells[i].classList.add("hint");
  setTimeout(() => cells[i] && cells[i].classList.remove("hint"), 400);
  checkWin();
}

function undo() {
  if (won || gameOver) return;
  const snaps = history.pop();
  if (!snaps) return;
  for (const s of snaps) {
    const r = rowOf(s.index), c = colOf(s.index);
    board[r][c] = s.value;
    notes[r][c] = new Set(s.notes);
    if (s.wasWrong) wrong.add(s.index); else wrong.delete(s.index);
    if (given[r][c] && s.value === 0) {
      // hint had locked the cell; restore non-given
      given[r][c] = false;
    }
  }
  render();
}

function toggleNotes() {
  notesMode = !notesMode;
  notesToggleBtn.textContent = "Notes: " + (notesMode ? "On" : "Off");
  notesToggleBtn.classList.toggle("active", notesMode);
}

// ---------------------------------------------------------------------------
// Win / lose / timer
// ---------------------------------------------------------------------------
function checkWin() {
  for (let r = 0; r < 9; r++)
    for (let c = 0; c < 9; c++)
      if (board[r][c] !== solution[r][c]) return false;
  endGame(true);
  return true;
}

function endGame(success) {
  stopTimer();
  if (success) {
    won = true;
    showModal("Solved!", `Time: ${timeStr()} &middot; Mistakes: ${mistakes} / ${MAX_MISTAKES}`, "New Game");
  } else {
    gameOver = true;
    showModal("Game Over", "Too many mistakes. Try a new puzzle.", "New Game");
  }
  render();
}

function startTimer() {
  stopTimer();
  timerStart = Date.now();
  timerHandle = setInterval(updateTimerUI, 250);
  updateTimerUI();
}
function stopTimer() {
  if (timerHandle) { clearInterval(timerHandle); timerHandle = null; }
}
function timeStr() {
  if (timerStart == null) return "00:00";
  const s = Math.floor((Date.now() - timerStart) / 1000);
  const m = Math.floor(s / 60), ss = s % 60;
  return `${String(m).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
}
function updateTimerUI() {
  timerEl.innerHTML = `&#9201; ${timeStr()}`;
}
function updateMistakesUI() {
  mistakesEl.innerHTML = `&#9888; ${mistakes} / ${MAX_MISTAKES}`;
  mistakesEl.classList.toggle("alert", mistakes > 0);
}

// ---------------------------------------------------------------------------
// Loading + API
// ---------------------------------------------------------------------------
function showLoading(on) {
  loadingEl.hidden = !on;
  newGameBtn.disabled = on;
}

async function newGame() {
  const difficulty = difficultyEl.value;
  showLoading(true);
  hideModal();
  try {
    const resp = await fetch(`/api/generate?difficulty=${encodeURIComponent(difficulty)}`);
    if (!resp.ok) throw new Error("Server returned " + resp.status);
    const data = await resp.json();
    if (!data || !data.puzzle) throw new Error("Bad response");
    loadPuzzle(data);
  } catch (e) {
    showModal("Error", "Could not generate a puzzle. Is the backend running on port 5000?", "Retry");
    console.error(e);
  } finally {
    showLoading(false);
  }
}

function loadPuzzle(data) {
  puzzle = data.puzzle.map((row) => row.slice());
  solution = data.solution.map((row) => row.slice());
  given = puzzle.map((row) => row.map((v) => v !== 0));
  board = puzzle.map((row) => row.slice());
  notes = Array.from({ length: 9 }, () => Array.from({ length: 9 }, () => new Set()));
  wrong = new Set();
  history = [];
  mistakes = 0;
  won = false;
  gameOver = false;
  selected = null;
  if (notesMode) toggleNotes();
  updateMistakesUI();
  startTimer();
  render();
}

// ---------------------------------------------------------------------------
// Modal
// ---------------------------------------------------------------------------
function showModal(title, body, actionLabel) {
  modalEl.hidden = false;
  modalTitle.textContent = title;
  modalBody.innerHTML = body;
  modalAction.textContent = actionLabel;
}
function hideModal() { modalEl.hidden = true; }

// ---------------------------------------------------------------------------
// Wire up controls
// ---------------------------------------------------------------------------
function attachEvents() {
  newGameBtn.addEventListener("click", () => { newGame(); boardEl.focus(); });
  undoBtn.addEventListener("click", () => { undo(); boardEl.focus(); });
  hintBtn.addEventListener("click", () => { giveHint(); boardEl.focus(); });
  notesToggleBtn.addEventListener("click", () => { toggleNotes(); boardEl.focus(); });
  modalAction.addEventListener("click", () => { hideModal(); newGame(); boardEl.focus(); });

  boardEl.addEventListener("keydown", (e) => {
    if (won || gameOver) return;
    const k = e.key;
    if (k >= "1" && k <= "9") {
      inputNumber(+k);
      e.preventDefault();
    } else if (k === "Backspace" || k === "Delete" || k === "0") {
      if (selected !== null) { eraseCell(selected); e.preventDefault(); }
    } else if (k === "ArrowLeft") { moveSelection(0, -1); e.preventDefault(); }
    else if (k === "ArrowRight") { moveSelection(0, 1); e.preventDefault(); }
    else if (k === "ArrowUp") { moveSelection(-1, 0); e.preventDefault(); }
    else if (k === "ArrowDown") { moveSelection(1, 0); e.preventDefault(); }
    else if (k === "n" || k === "N") { toggleNotes(); e.preventDefault(); }
    else if (k === "h" || k === "H") { giveHint(); e.preventDefault(); }
    else if (k === "u" || k === "U" || (e.ctrlKey && (k === "z" || k === "Z"))) { undo(); e.preventDefault(); }
  });
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------
buildBoard();
buildNumpad();
attachEvents();
updateMistakesUI();
updateTimerUI();
newGame();
boardEl.focus();