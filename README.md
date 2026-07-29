# Sudoku

A browser Sudoku game with a Python/Flask backend and a vanilla HTML/CSS/JS
frontend. All sudoku logic (validation, solving, solution counting, puzzle
generation) is implemented from scratch — no external sudoku packages.

![Python](https://img.shields.io/badge/python-3.8+-blue) ![Flask](https://img.shields.io/badge/flask-3.x-black) ![JS](https://img.shields.io/badge/frontend-vanilla_JS-yellow) ![Made with opencode](https://img.shields.io/badge/built_with-opencode_+_GLM_5.2_(max)-purple)

## Origin / making-of

This project was built as a follow-up to a coding-assistant comparison video:
**https://youtu.be/phtIqZcVLQE**

The entire game — backend sudoku engine plus the HTML/CSS/JS frontend — was
produced from a single plain-language prompt using
[opencode](https://opencode.ai) with the **GLM 5.2 (max)** model. No
sudoku-related packages were used; the generator/solver/uniqueness logic is
all hand-written from the prompt's instructions, and the result was verified
end-to-end (engine self-test + live API) on Python 3.13.

### The initial prompt that kicked it off

> Code a sudoku browser game. The game should have a button for generating a
> sudoku and a dropdown for selecting the difficulty level.
>
> Then the sudoku shall be displayed, the user shall be able to play it. With
> all the rules that are usual. Make sure it works completely and is
> well-designed. Do not use external packages for the sudoku logic. Implement
> the algorithms yourself for all necessary parts.
>
> Stack: Python Backend, HTML JS CSS Frontend

## Screenshots

![Game in play](docs/screenshot1.png)

> Run the game (see [Setup & run](#setup--run)) and play it yourself — verified
> end-to-end on Python 3.13.

## Features

- Generate a fresh puzzle with the **New Game** button
- Choose **Easy / Medium / Hard / Expert** from the dropdown
  (targets ~40 / 48 / 54 / 58 empty cells)
- Every generated puzzle has a **unique solution** (verified during generation)
- Full sudoku rules enforced live: row, column and 3x3 box conflicts highlighted
- Cell selection with row/column/box highlighting and same-number highlighting
- Pencil-mark **notes** toggle (3x3 mini-grid per cell)
- **Hint** reveals one correct cell, **Undo** reverts the last action
- Timer and a 3-mistakes limit (game over on the third wrong entry)
- Keyboard controls (see below) and on-screen number pad
- Win detection with a summary modal
- Responsive layout (works on phone-sized screens)

## Project layout

```
sudoku-game/
├── backend/
│   ├── app.py            # Flask server + API
│   ├── sudoku.py         # Hand-written engine (no deps)
│   └── requirements.txt # Flask
└── frontend/
    ├── index.html
    ├── styles.css
    └── script.js
```

## Prerequisites

- **Python 3.8+** (the `python` command must work in your terminal)
  If it isn't installed, get it from https://python.org or run:
  ```powershell
  winget install Python.Python.3
  ```
  Then reopen your terminal so PATH updates and verify with `python --version`.

## Setup & run

```powershell
# 0. Clone and enter the project
git clone https://github.com/gvrlab/sudoku-game.git
cd sudoku-game

# 1. (Recommended) create & activate a virtual environment
python -m venv .venv
.\.venv\Scripts\Activate.ps1      # Windows PowerShell
# source .venv/bin/activate        # macOS/Linux

# 2. Install dependencies (Flask)
pip install -r backend/requirements.txt

# 3. Start the server
python backend/app.py

# 4. Open the game in your browser
#    http://127.0.0.1:5000
```

## Quick start (one-liner, from the repo root)

```powershell
pip install -r backend/requirements.txt; python backend/app.py
```

## Verify the engine (no Flask needed)

The engine has a built-in self-test that generates one puzzle per difficulty,
checks each has a unique solution, and prints a summary:

```powershell
python backend/sudoku.py
```

Expected output:
```
easy    : unique=OK  empty=40  target=40
medium  : unique=OK  empty=48  target=48
hard    : unique=OK  empty=54  target=54
expert  : unique=OK  empty=58  target=58
All engine tests passed.
```
(`expert` may report fewer than 58 empty cells if uniqueness couldn't be
preserved within the attempt budget — it's still a valid unique puzzle.)

There's also a quick HTTP sanity check while the server is running:
`http://127.0.0.1:5000/api/test` → `{"ok": true, "unique": true, ...}`

## How to play

1. Pick a difficulty and click **New Game**.
2. Click a cell, then:
   - Type **1–9** to enter a number
   - **Backspace / Delete / 0** to erase
   - **Arrow keys** to move the selection
   - **N** to toggle Notes mode (pencil marks)
   - **H** for a hint, **U** (or Ctrl+Z) to undo
3. Or use the on-screen number pad / buttons.

A wrong entry increments the mistake counter and the cell flashes red. Three
mistakes ends the game. Fill every cell correctly to win.

## API

| Method | Endpoint                          | Description                         |
|--------|-----------------------------------|-------------------------------------|
| GET    | `/`                               | Serves `index.html`                 |
| GET    | `/styles.css`, `/script.js`       | Static frontend assets              |
| GET    | `/api/generate?difficulty=medium` | Returns `{puzzle, solution, ...}`  |
| GET    | `/api/test`                       | Runs an engine sanity check         |

## Implementation notes

The sudoku engine in `backend/sudoku.py`:

- `is_valid` — row/column/3x3-box rule check
- `solve` — deterministic backtracking solver
- `count_solutions(board, limit=2)` — bounded DFS that stops once a second
  solution is found; this is what powers the uniqueness guarantee
- `fill_board` — randomized backtracking that produces a complete grid
- `generate` — builds a full random solution, then removes cells in random
  order, keeping a removal **only if** the puzzle still has exactly one
  solution; up to 5 attempts to reach the difficulty's empty-cell target