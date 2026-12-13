"""Stratify Lichess puzzle CSV leads before the Exalted verification pass."""
import argparse
from collections import defaultdict
import csv
from importlib import import_module
from itertools import zip_longest
import json
from pathlib import Path
import random
import sys

import chess

position_data = import_module("collect-challenge-mates").position_data
TACTICS = ("arabianMate", "smotheredMate", "scholarsMate", "backRankMate", "underPromotion",
           "defensiveMove", "interference", "clearance", "deflection", "pin", "fork", "skewer", "sacrifice",
           "capturingDefender", "xRayAttack", "promotion", "intermezzo", "discoveredAttack", "trappedPiece",
           "hangingPiece", "rookEndgame", "pawnEndgame", "bishopEndgame", "knightEndgame", "queenEndgame")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    buckets = defaultdict(list)
    for row in csv.DictReader(sys.stdin):
        if not row.get("Themes"):
            continue
        rating = int(row["Rating"])
        if int(row["RatingDeviation"]) > 110 or int(row["Popularity"]) < 65 or int(row["NbPlays"]) < 30 or rating > 2600:
            continue
        themes = set(row["Themes"].split())
        mate = next((distance for distance in range(1, 4) if f"mateIn{distance}" in themes), 0)
        theme = next((key for key in TACTICS if key in themes), "other")
        if not mate and ("mate" in themes or theme == "other" or rating < 700):
            continue
        preceding, *moves = row["Moves"].split()
        if not moves or (not mate and len(moves) > 9):
            continue
        phase = next((name for name in ("opening", "middlegame", "endgame") if name in themes), "transition")
        bucket = buckets[mate, phase, rating // 200, theme]
        if len(bucket) >= 85:
            continue
        position = chess.Board(row["FEN"])
        position.push_uci(preceding)
        if len(position.piece_map()) < 7:
            continue
        if (not mate and position.halfmove_clock) or (mate and position.halfmove_clock + 2 * mate - 1 >= 8):
            continue
        first = position.parse_uci(moves[0])
        if not mate and rating < 1150 and not (position.gives_check(first) or position.is_capture(first) or first.promotion):
            continue
        bucket.append({
            "id": row["PuzzleId"], "mate": mate, "rating": rating, "game": row["GameUrl"], "phase": phase,
            "theme": theme, "setup": position_data(position), "first": moves[0][:4] + moves[0][4:].upper(),
        })

    randomizer = random.Random(61)
    groups = list(buckets.values())
    for group in groups:
        randomizer.shuffle(group)
    randomizer.shuffle(groups)
    args.output.mkdir(parents=True, exist_ok=True)
    with (args.output / "mate.jsonl").open("w") as mates, (args.output / "material.jsonl").open("w") as material:
        for block in zip_longest(*groups):
            for item in filter(None, block):
                print(json.dumps(item), file=mates if item["mate"] else material)


if __name__ == "__main__":
    main()
