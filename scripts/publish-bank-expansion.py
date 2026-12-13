"""Audit and publish staged verified regular puzzles from the offline verifier."""
import argparse
from collections import Counter, defaultdict
import json
from pathlib import Path
import random

import chess

from importlib import import_module

taxonomy = import_module("tag-puzzle-library")
ASSETS = taxonomy.ASSETS
CATEGORIES = ("checkmate", "material")
PRICE = {chess.PAWN: 100, chess.KNIGHT: 310, chess.BISHOP: 330, chess.ROOK: 500, chess.QUEEN: 900, chess.KING: 0}
PRIORITY = (
    "mixed", "smothered", "arabian", "scholars", "back-rank", "underpromotion",
    "zwischenzug", "overload", "deflection", "attraction", "interference", "remove-defender", "x-ray",
    "fork", "skewer", "pin", "double-check", "discovered", "clearance", "sacrifice",
    "countercheck", "counterattack", "trap", "desperado", "undermining", "defense", "promotion", "pawn-break", "race", "transition", "opposition",
    "endgame-defense", "passer", "basic-mate",
)
ENDGAMES = ("pawn-endgame", "knight-endgame", "bishop-endgame", "bishop-knight",
            "rook-endgame", "queen-endgame", "mixed-endgame")


def read_puzzle(category, entry):
    return json.loads((ASSETS / category / (entry["id"] + ".json")).read_text())


def balance(board, solver):
    return sum(PRICE[piece.piece_type] * (1 if piece.color == solver else -1)
               for piece in board.piece_map().values())


def context(board, tags):
    count = len(board.piece_map())
    if count <= 10:
        stage = "simplified-endgame"
    elif count <= 15:
        stage = "complex-endgame"
    elif board.fullmove_number <= 10 and count >= 25:
        stage = "early-opening"
    elif board.fullmove_number <= 16 and count >= 22:
        stage = "opening-transition"
    elif count <= 20:
        stage = "late-middlegame"
    else:
        stage = "middlegame"
    characteristics = set()
    pawns = {color: list(board.pieces(chess.PAWN, color)) for color in chess.COLORS}
    files = {color: Counter(chess.square_file(square) for square in pawns[color]) for color in chess.COLORS}
    free = sum(file not in files[chess.WHITE] and file not in files[chess.BLACK] for file in range(8))
    locks = sum(white + 8 in pawns[chess.BLACK] for white in pawns[chess.WHITE])
    characteristics.add("open" if free >= 2 else "closed" if free == 0 and locks >= 2 else "semi-open")
    for color in chess.COLORS:
        if any(n > 1 for n in files[color].values()):
            characteristics.add("doubled-pawns")
        if any(file - 1 not in files[color] and file + 1 not in files[color] for file in files[color]):
            characteristics.add("isolated-pawn")
        for square in pawns[color]:
            file, rank = chess.square_file(square), chess.square_rank(square)
            if not any(abs(chess.square_file(other) - file) <= 1 and
                       (chess.square_rank(other) - rank) * (1 if color else -1) > 0 for other in pawns[not color]):
                characteristics.add("passed-pawn")
            if (2 <= rank <= 5 and file + 1 in files[color] and file > 0 and file < 6 and
                    square + 1 in pawns[color] and file - 1 not in files[color] and file + 2 not in files[color]):
                characteristics.add("hanging-pawns")
    kings = [board.king(color) for color in chess.COLORS]
    if all(square is not None and chess.square_rank(square) in (0, 7) and chess.square_file(square) in (1, 2, 6, 7)
           for square in kings):
        wings = [chess.square_file(square) < 4 for square in kings]
        characteristics.add("same-wing-kings" if wings[0] == wings[1] else "opposite-wing-kings")
    bishops = [list(board.pieces(chess.BISHOP, color)) for color in chess.COLORS]
    if all(len(army) == 1 for army in bishops):
        colors = [(chess.square_rank(army[0]) + chess.square_file(army[0])) % 2 for army in bishops]
        if colors[0] != colors[1]:
            characteristics.add("opposite-colored-bishops")
    characteristics.add("equal-material" if balance(board, board.turn) == 0 else "material-imbalance")
    if "defense" in tags or "countercheck" in tags:
        characteristics.add("attack-and-defense")
    if "transition" in tags:
        characteristics.add("conversion")
    return stage, sorted(characteristics)


def snapshot(board, stored):
    return board.turn == (stored["turn"] == "w") and {
        chess.square_name(sq): ("w" if p.color else "b") + p.symbol().upper() for sq, p in board.piece_map().items()
    } == stored["board"]


def as_move(row):
    return chess.Move.from_uci(row["from"] + row["to"] + row.get("promotion", "").lower())


def replay(board, steps, line, category, target, solver, alternate=False):
    if len(line) != len(steps) * 2 - 1:
        return False
    for index, step in enumerate(steps):
        move = as_move(step["move"])
        legal = set(board.legal_moves)
        rejected = {as_move(entry) for entry in step.get("rejected", [])}
        alternatives = step.get("alternatives", [])
        accepted = {move, *(as_move(branch["steps"][0]["move"]) for branch in alternatives)}
        if (move != as_move(line[index * 2]) or set(map(as_move, step["legal"])) != legal
                or not accepted <= legal or rejected & accepted or not rejected <= legal):
            return False
        if category == "checkmate" and not (alternate and index == 0) and accepted | rejected != legal:
            return False
        for branch in alternatives:
            if not replay(board.copy(), branch["steps"], branch["line"], category, target, solver, alternate=True):
                return False
        board.push(move)
        if index < len(steps) - 1:
            reply = as_move(step["response"])
            if not snapshot(board, step["afterMove"]) or reply != as_move(line[index * 2 + 1]) or reply not in board.legal_moves:
                return False
            board.push(reply)
        if not snapshot(board, step["position"]):
            return False
    if category == "checkmate":
        return board.is_checkmate()
    return balance(board, solver) >= target and not board.is_checkmate() and not board.is_stalemate()


def source_game(puzzle):
    url = puzzle.get("source", {}).get("game")
    if not isinstance(url, str) or "lichess.org/" not in url:
        return None
    path = url.split("lichess.org/", 1)[1].split("#")[0].split("?")[0].strip("/")
    if path.startswith("game/"):
        path = path[5:]
    identifier = path.split("/")[0]
    return identifier if len(identifier) in (8, 12) and identifier.isalnum() else None


def fingerprints(board):
    oriented = board if board.turn == chess.WHITE else board.mirror()
    return sorted((oriented.board_fen(), oriented.transform(chess.flip_horizontal).board_fen()))


def position_set(board, horizontal=False):
    board = board if board.turn == chess.WHITE else board.mirror()
    if horizontal:
        board = board.transform(chess.flip_horizontal)
    return frozenset((sq, p.symbol()) for sq, p in board.piece_map().items())


def tactical_pattern(puzzle, board, tags):
    primary = next((theme for theme in PRIORITY if theme in tags), None)
    move = as_move(puzzle["line"][0])
    return (puzzle["category"], primary, board.piece_type_at(move.from_square), board.piece_type_at(move.to_square),
            min(3, len(puzzle["steps"])))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("report", type=Path)
    parser.add_argument("staging", type=Path, nargs="*")
    parser.add_argument("--target", type=int, default=6000, help="Maximum number of regular puzzles")
    args = parser.parse_args()
    index_path = ASSETS / "index.json"
    index = json.loads(index_path.read_text())
    seen = set()
    ids = set()
    games = set()
    patterns = defaultdict(list)
    report = {"added": Counter(), "declined": Counter(), "before": {}, "breakdown": {}}
    regular = {category: [] for category in CATEGORIES}
    for category in CATEGORIES:
        report["before"][category] = len(index[category])
        for row in [*index[category], *index["challenge"][category]]:
            puzzle = read_puzzle(category, row)
            board = taxonomy.position(puzzle["origin"])
            ids.add(row["id"])
            seen.add(fingerprints(board)[0])
            games.add(source_game(puzzle))
            if not puzzle.get("challenge"):
                regular[category].append((row, puzzle, board))
                patterns[tactical_pattern(puzzle, board, taxonomy.motifs(puzzle))].append(position_set(board))
    staged = [puzzle for path in args.staging for puzzle in json.loads(path.read_text())]
    random.Random(71).shuffle(staged)
    regular_count = sum(len(index[category]) for category in CATEGORIES)
    for puzzle in staged:
        if regular_count >= args.target:
            break
        category = puzzle["category"]
        board = taxonomy.position(puzzle["origin"])
        key = fingerprints(board)[0]
        game = source_game(puzzle)
        if puzzle["id"] in ids or key in seen or (game and game in games):
            report["declined"]["duplicate source or layout"] += 1
            continue
        target = balance(board, board.turn) + puzzle.get("gain", 0)
        if not replay(board.copy(), puzzle["steps"], puzzle["line"], category, target, board.turn):
            report["declined"]["independent legal replay"] += 1
            continue
        tags = taxonomy.motifs(puzzle)
        pattern = tactical_pattern(puzzle, board, tags)
        direct, mirrored = position_set(board), position_set(board, True)
        if any(max(len(direct & old) / len(direct | old), len(mirrored & old) / len(mirrored | old)) >= .84
               for old in patterns[pattern]):
            report["declined"]["similar layout, tactic and depth"] += 1
            continue
        patterns[pattern].append(direct)
        seen.add(key)
        games.add(game)
        ids.add(puzzle["id"])
        row = {field: puzzle[field] for field in ("id", "difficulty", "revision")}
        puzzle["ratingBasis"] = "Lichess solve-rating estimate"
        regular[category].append((row, puzzle, board))
        index[category].append(row)
        (ASSETS / category / (puzzle["id"] + ".json")).write_text(json.dumps(puzzle, separators=(",", ":")) + "\n")
        report["added"][category] += 1
        regular_count += 1

    for category, entries in regular.items():
        counts = {key: Counter() for key in ("phase", "structures", "side", "theme", "ratingBand")}
        for row, puzzle, board in entries:
            tags = taxonomy.motifs(puzzle)
            stage, structure = context(board, tags)
            primary = next((theme for theme in (*PRIORITY, *ENDGAMES, "mate-1", "mate-2", "mate-3") if theme in tags), None)
            row["stage"] = stage
            row["primaryTheme"] = primary or ("material-gain" if category == "material" else "mate")
            counts["phase"][stage] += 1
            counts["structures"].update(structure)
            counts["side"][puzzle["side"]] += 1
            counts["theme"].update(tags)
            counts["ratingBand"][row["difficulty"] // 100 * 100] += 1
        report["breakdown"][category] = counts

    index_path.write_text(json.dumps(index, indent=2) + "\n")
    args.report.write_text(json.dumps(report, indent=2) + "\n")
    print("Added", dict(report["added"]), "Declined", dict(report["declined"]))


if __name__ == "__main__":
    main()
