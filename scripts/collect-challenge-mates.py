"""Screen Lichess CSV from stdin for exact-mate Challenge leads.

Run zstdcat ARCHIVE | python scripts/collect-challenge-mates.py OUTPUT_DIR.
The archive line is a lead. verify-challenge-revision.mjs proves the objective.
"""
import argparse
from collections import defaultdict
import csv
import json
from pathlib import Path
import sys

import chess


def position_data(board):
    return {
        "board": {chess.square_name(square): ("w" if piece.color else "b") + piece.symbol().upper()
                  for square, piece in board.piece_map().items()},
        "turn": "w" if board.turn else "b",
        "castling": {
            "wK": board.has_kingside_castling_rights(chess.WHITE),
            "wQ": board.has_queenside_castling_rights(chess.WHITE),
            "bK": board.has_kingside_castling_rights(chess.BLACK),
            "bQ": board.has_queenside_castling_rights(chess.BLACK),
        },
        "ep": chess.square_name(board.ep_square) if board.ep_square is not None else None,
        "halfmove": board.halfmove_clock,
        "fullmove": board.fullmove_number,
    }


def screen(row):
    if "mateIn5" not in (row.get("Themes") or "").split():
        return None
    position = chess.Board(row["FEN"])
    first, *continuation = row["Moves"].split()
    position.push_uci(first)
    # The last move must reset the reversible segment so a complete PGN
    # is unnecessary for repetition and fifty-move claims.
    if position.halfmove_clock or len(continuation) not in range(9, 24, 2):
        return None
    count = len(position.piece_map())
    if count < 6:
        return None
    if position.fullmove_number <= 15 and count >= 24:
        stage = "opening"
    elif count >= 20:
        stage = "middlegame"
    elif count >= 14:
        stage = "transition"
    else:
        stage = "endgame"
    replay = position.copy()
    solver_choices = 0
    defender_choices = 0
    for move in continuation:
        choices = replay.legal_moves.count()
        if replay.turn == position.turn:
            solver_choices += choices > 1
        else:
            defender_choices += choices
        replay.push_uci(move)
    if not replay.is_checkmate() or solver_choices < 3:
        return None
    return {
        "distance": (len(continuation) + 1) // 2,
        "id": row["PuzzleId"], "game": row["GameUrl"], "stage": stage,
        "rating": int(row["Rating"]), "setup": position_data(position),
        "pv": [move[:4] + move[4:].upper() for move in continuation],
        "priority": defender_choices,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    stages = defaultdict(list)
    for row in csv.DictReader(sys.stdin):
        lead = screen(row)
        if lead:
            stages[lead["stage"]].append(lead)
    args.output.mkdir(parents=True, exist_ok=True)
    for stage, leads in stages.items():
        leads.sort(key=lambda lead: (lead["priority"], -lead["rating"], lead["id"]))
        with (args.output / f"{stage}.jsonl").open("w") as output:
            for lead in leads:
                print(json.dumps(lead), file=output)


if __name__ == "__main__":
    main()
