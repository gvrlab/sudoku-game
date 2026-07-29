"""Flask server for the Sudoku game.

Serves the static frontend and one JSON endpoint for puzzle generation.
Run:  python app.py   then open http://127.0.0.1:5000
"""
import os
from flask import Flask, send_from_directory, jsonify, request

from sudoku import generate, _count_solutions, DIFFICULTY_TARGETS

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
FRONTEND_DIR = os.path.normpath(os.path.join(BASE_DIR, "..", "frontend"))

app = Flask(__name__, static_folder=None)

VALID_DIFFICULTIES = ("easy", "medium", "hard", "expert")


@app.route("/")
def index():
    return send_from_directory(FRONTEND_DIR, "index.html")


@app.route("/<path:path>")
def static_files(path):
    return send_from_directory(FRONTEND_DIR, path)


@app.route("/api/generate")
def api_generate():
    difficulty = request.args.get("difficulty", "easy").lower()
    if difficulty not in VALID_DIFFICULTIES:
        return jsonify({"error": "invalid difficulty"}), 400
    try:
        result = generate(difficulty)
    except Exception as exc:  # pragma: no cover - defensive
        return jsonify({"error": str(exc)}), 500
    return jsonify(result)


@app.route("/api/test")
def api_test():
    """Sanity endpoint: generate a medium puzzle and report uniqueness."""
    result = generate("medium")
    test = [row[:] for row in result["puzzle"]]
    unique = _count_solutions(test, limit=2) == 1
    return jsonify({
        "ok": unique,
        "unique": unique,
        "empty": result["empty"],
        "targets": DIFFICULTY_TARGETS,
    })


if __name__ == "__main__":
    print(f"Serving frontend from {FRONTEND_DIR}")
    app.run(host="127.0.0.1", port=5000, debug=True)