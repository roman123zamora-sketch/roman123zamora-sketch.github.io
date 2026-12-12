"""Measure the tactical progression of the published library using python-chess."""
import json
import re
from pathlib import Path
from statistics import median

import chess

ROOT = Path(__file__).resolve().parents[1] / "assets" / "puzzles"
library = (ROOT.parents[1] / "game" / "puzzle-library.js").read_text()
BANDS = json.loads(re.search(r"export const levels = (\[.*?\]);", library, re.S)[1])
VALUES = (0, 100, 310, 330, 500, 900, 0)


def material(board, side):
    return sum(VALUES[piece.piece_type] * (1 if piece.color == side else -1)
               for piece in board.piece_map().values())


def features(puzzle):
    board = chess.Board.empty()
    origin = puzzle["origin"]
    for square, symbol in origin["board"].items():
        board.set_piece_at(chess.parse_square(square), chess.Piece.from_symbol(
            symbol[1] if symbol[0] == "w" else symbol[1].lower()))
    board.turn = origin["turn"] == "w"
    for right, square in (("wK", chess.H1), ("wQ", chess.A1), ("bK", chess.H8), ("bQ", chess.A8)):
        if origin.get("castling", {}).get(right):
            board.castling_rights |= chess.BB_SQUARES[square]
    if origin.get("ep"):
        board.ep_square = chess.parse_square(origin["ep"])
    side = board.turn
    initial = material(board, side)
    turns = quiet = threats = defenses = cost = 0
    for index, intent in enumerate(puzzle["line"]):
        move = chess.Move.from_uci(intent["from"] + intent["to"] + intent.get("promotion", "").lower())
        if move not in board.legal_moves:
            raise ValueError(f'Illegal line move {move} in {puzzle["id"]}')
        if index % 2 == 0:
            turns += 1
            quiet += not (board.is_capture(move) or board.gives_check(move) or move.promotion)
            threats += min(8, sum(other != move and (
                board.gives_check(other) or board.piece_type_at(other.to_square) in
                (chess.KNIGHT, chess.BISHOP, chess.ROOK, chess.QUEEN)
            ) for other in board.legal_moves))
        else:
            defenses += min(6, board.legal_moves.count() - 1)
        board.push(move)
        if index % 2:
            cost = max(cost, initial - material(board, side))

    sacrifice = cost >= 175
    # Count decisions, competing tactics, and defensive branches separately.
    # Cap branching bonuses so clutter cannot outweigh a concrete combination.
    score = (turns - 1) * 8 + min(16, threats) + min(15, defenses) * 2
    score += quiet * 6 + (12 if sacrifice else 0)
    if puzzle["category"] == "checkmate" and not board.is_checkmate():
        raise ValueError(f'Unfinished mate in {puzzle["id"]}')
    if puzzle["category"] == "material" and material(board, side) - initial < puzzle["gain"]:
        raise ValueError(f'Unfinished material gain in {puzzle["id"]}')
    return dict(score=score, turns=turns, quiet=quiet, sacrifice=sacrifice)


def audit():
    index = json.loads((ROOT / "index.json").read_text())
    failures = []
    for category in ("checkmate", "material"):
        entries = index[category]
        print(category, "tier: median score, solver turns, quiet lines, sacrifices")
        scores = []
        for band, (low, high) in enumerate(BANDS):
            high += band == len(BANDS) - 1
            positions = [features(json.loads((ROOT / category / f'{p["id"]}.json').read_text()))
                         for p in entries if low <= p["difficulty"] < high]
            if len(positions) != 25:
                print(f"{low}: {len(positions)}/25 verified")
            if not positions:
                continue
            typical = median(p["score"] for p in positions)
            scores.append(typical)
            print(f"{low}: {typical:4g}, "
                  f"{median(p['turns'] for p in positions):g}, "
                  f"{sum(p['quiet'] > 0 for p in positions)}/{len(positions)}, "
                  f"{sum(p['sacrifice'] for p in positions)}/{len(positions)}")

        if any(previous >= current for previous, current in zip(scores, scores[1:])):
            failures.append(f"{category} has neighboring bands without strictly rising feature medians")
        challenge = [features(json.loads((ROOT / category / f'{p["id"]}.json').read_text()))
                     for p in index.get("challenge", {}).get(category, [])]
        if challenge:
            print(f"Challenge: {len(challenge)}/25, solver turns {min(p['turns'] for p in challenge)}–{max(p['turns'] for p in challenge)}")
    for failure in failures:
        print(failure)
    if failures:
        raise SystemExit(1)


if __name__ == "__main__":
    audit()
