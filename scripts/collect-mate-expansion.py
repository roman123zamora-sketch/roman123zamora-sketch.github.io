"""Prepare positions from the public-domain Lichess puzzle CSV for offline proof."""
import argparse
import csv
import json
import random
from collections import defaultdict

import chess


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive")
    parser.add_argument("output")
    parser.add_argument("--per-length", type=int, default=1400)
    args = parser.parse_args()
    buckets = defaultdict(list)
    with open(args.archive) as archive:
        for row in csv.DictReader(archive):
            if int(row["Popularity"]) < 55 or int(row["RatingDeviation"]) > 110:
                continue
            themes = row["Themes"].split()
            mate = next((count for count in range(1, 5) if f"mateIn{count}" in themes), None)
            if not mate:
                continue
            board = chess.Board(row["FEN"])
            first, *line = row["Moves"].split()
            if not line:
                continue
            try:
                board.push_uci(first)
            except chess.IllegalMoveError:
                continue
            # Fewer than eight reversible plies cannot repeat a position
            # three times. This keeps claims decidable without a PGN fetch.
            if board.halfmove_clock + 2 * mate - 1 >= 8:
                continue
            cells = board.piece_map()
            if len(cells) < 8:
                continue
            rating = int(row["Rating"])
            phase = ("opening" if board.fullmove_number <= 11 else "endgame" if len(cells) <= 13
                     else "middlegame")
            buckets[mate, board.turn, phase].append({
                "id": row["PuzzleId"], "game": row["GameUrl"], "fen": board.fen(en_passant="fen"),
                "mate": mate, "rating": rating, "setup": {
                    "board": {chess.square_name(square): ("w" if piece.color else "b") + piece.symbol().upper()
                              for square, piece in cells.items()},
                    "turn": "w" if board.turn else "b",
                    "castling": {"wK": board.has_kingside_castling_rights(chess.WHITE),
                                 "wQ": board.has_queenside_castling_rights(chess.WHITE),
                                 "bK": board.has_kingside_castling_rights(chess.BLACK),
                                 "bQ": board.has_queenside_castling_rights(chess.BLACK)},
                    "ep": chess.square_name(board.ep_square) if board.ep_square is not None else None,
                    "halfmove": board.halfmove_clock, "fullmove": board.fullmove_number},
                "first": line[0][:4] + line[0][4:].upper(),
            })
    randomizer = random.Random(34)
    for bucket in buckets.values():
        randomizer.shuffle(bucket)
    with open(args.output, "w") as output:
        for mate in range(1, 5):
            groups = [iter(buckets[mate, side, phase]) for phase in ("middlegame", "endgame", "opening")
                      for side in (chess.WHITE, chess.BLACK)]
            for index in range(args.per_length):
                for offset in range(len(groups)):
                    item = next(groups[(index + offset) % len(groups)], None)
                    if item:
                        output.write(json.dumps(item) + "\n")
                        break
                else:
                    break


if __name__ == "__main__":
    main()
