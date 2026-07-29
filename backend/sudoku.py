"""Sudoku engine — pure Python, no external dependencies.

Implements:
- rule validation (row / column / 3x3 box)
- backtracking solver
- bounded solution counter (used for uniqueness checks)
- randomized full-grid generator
- puzzle generator that removes cells while preserving a unique solution

A board is a list of 9 lists of 9 ints, where 0 means "empty".
"""
import random

SIZE = 9
BOX = 3


def _is_valid(board, row, col, num):
    """True if `num` can be placed at (row, col) without breaking sudoku rules."""
    for c in range(SIZE):
        if board[row][c] == num:
            return False
    for r in range(SIZE):
        if board[r][col] == num:
            return False
    br = (row // BOX) * BOX
    bc = (col // BOX) * BOX
    for r in range(br, br + BOX):
        for c in range(bc, bc + BOX):
            if board[r][c] == num:
                return False
    return True


def _find_empty(board):
    for r in range(SIZE):
        for c in range(SIZE):
            if board[r][c] == 0:
                return (r, c)
    return None


def solve(board):
    """Solve `board` in place (deterministic backtracking). Returns True if solved."""
    cell = _find_empty(board)
    if cell is None:
        return True
    r, c = cell
    for num in range(1, 10):
        if _is_valid(board, r, c, num):
            board[r][c] = num
            if solve(board):
                return True
            board[r][c] = 0
    return False


def _count_solutions(board, limit=2):
    """Count solutions up to `limit`. Restores board to its original state."""
    count = [0]

    def backtrack():
        if count[0] >= limit:
            return
        cell = _find_empty(board)
        if cell is None:
            count[0] += 1
            return
        r, c = cell
        for num in range(1, 10):
            if _is_valid(board, r, c, num):
                board[r][c] = num
                backtrack()
                board[r][c] = 0
                if count[0] >= limit:
                    return

    backtrack()
    return count[0]


def _fill_board(board):
    """Fill an (initially empty) board with a random complete solution."""
    cell = _find_empty(board)
    if cell is None:
        return True
    r, c = cell
    nums = list(range(1, 10))
    random.shuffle(nums)
    for num in nums:
        if _is_valid(board, r, c, num):
            board[r][c] = num
            if _fill_board(board):
                return True
            board[r][c] = 0
    return False


def generate_solution():
    """Return a fresh, complete, randomized sudoku solution board."""
    board = [[0] * SIZE for _ in range(SIZE)]
    _fill_board(board)
    return board


# Empty-cell targets per difficulty. Lower = easier (more givens).
DIFFICULTY_TARGETS = {
    "easy": 40,
    "medium": 48,
    "hard": 54,
    "expert": 58,
}


def generate(difficulty):
    """Generate a puzzle for `difficulty`.

    Returns dict: {puzzle, solution, difficulty, empty}
    where puzzle has 0s for empty cells and solution is the unique full solution.
    Every generated puzzle has a single unique solution (verified).
    """
    target = DIFFICULTY_TARGETS.get(difficulty, 40)

    best = None
    best_empty = -1

    for _ in range(5):
        solution = generate_solution()
        puzzle = [row[:] for row in solution]

        positions = [(r, c) for r in range(SIZE) for c in range(SIZE)]
        random.shuffle(positions)

        removed = 0
        for (r, c) in positions:
            if removed >= target:
                break
            backup = puzzle[r][c]
            if backup == 0:
                continue
            puzzle[r][c] = 0
            test = [row[:] for row in puzzle]
            if _count_solutions(test, limit=2) != 1:
                puzzle[r][c] = backup
            else:
                removed += 1

        if removed > best_empty:
            best_empty = removed
            best = {
                "puzzle": [row[:] for row in puzzle],
                "solution": [row[:] for row in solution],
                "difficulty": difficulty,
                "empty": removed,
            }

        if removed >= target:
            break

    return best


def _self_test():
    for diff in ("easy", "medium", "hard", "expert"):
        result = generate(diff)
        puzzle = result["puzzle"]
        solution = result["solution"]

        full = [row[:] for row in solution]
        assert solve(full), f"{diff}: solution not solvable"
        assert all(0 not in row for row in full), f"{diff}: solution incomplete"

        for r in range(SIZE):
            for c in range(SIZE):
                if puzzle[r][c] != 0:
                    assert puzzle[r][c] == solution[r][c], f"{diff}: given mismatch"

        test = [row[:] for row in puzzle]
        assert _count_solutions(test, limit=2) == 1, f"{diff}: not unique"

        empty = sum(1 for r in range(SIZE) for c in range(SIZE) if puzzle[r][c] == 0)
        print(f"{diff:7s}: unique=OK  empty={empty:2d}  target={DIFFICULTY_TARGETS[diff]}")

    print("All engine tests passed.")


if __name__ == "__main__":
    _self_test()