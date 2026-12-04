"""Rerate verified puzzles without changing surviving IDs or inventing proofs."""
import argparse
import json
from pathlib import Path
from statistics import median

import chess

from runpy import run_path

_audit = run_path(str(Path(__file__).with_name("audit-puzzle-difficulty.py")))
ROOT, BANDS, features = (_audit[key] for key in ("ROOT", "BANDS", "features"))


def canonical_position(fen):
    board = chess.Board(fen)
    mirrored = board.mirror()
    return min(position.board_fen() for position in (
        board, mirrored, board.transform(chess.flip_horizontal),
        mirrored.transform(chess.flip_horizontal)
    ))


def curate(existing, candidates):
    boards, ideas, ids = set(), set(), set()
    chosen = {"checkmate": [], "material": []}
    reserve = {category: [] for category in chosen}
    for group, destination in ((existing, chosen), (candidates, reserve)):
        for puzzle in group:
            category = puzzle.get("category")
            if category not in chosen or not puzzle.get("source") or not puzzle.get("idea"):
                continue
            if category == "material" and puzzle.get("materialProof") not in (2, 3):
                continue
            if not puzzle["origin"].get("history") or len(puzzle["line"]) % 2 != 1:
                continue
            board = canonical_position(puzzle["fen"])
            if board in boards or puzzle["idea"] in ideas or puzzle["id"] in ids:
                continue
            try:
                stats = features(puzzle)
            except ValueError:
                continue
            boards.add(board)
            ideas.add(puzzle["idea"])
            ids.add(puzzle["id"])
            destination[category].append((puzzle, stats))

    result = []
    original = {puzzle["id"]: puzzle["difficulty"] for puzzle in existing}
    for category, rows in chosen.items():
        def rank(row):
            puzzle, stats = row
            return stats["score"], stats["turns"], stats["quiet"], stats["sacrifice"], puzzle["id"]

        quota = len(BANDS) * 25
        rows.extend(sorted(reserve[category], key=rank, reverse=True)[:max(0, quota - len(rows))])
        rows.sort(key=rank)
        for tier, (low, high) in enumerate(BANDS):
            group = rows[25*tier:25*(tier+1)]
            kept = rerated = added = 0
            for number, (puzzle, stats) in enumerate(group, 1):
                previous = original.get(puzzle["id"])
                if previous is not None and low <= previous < high:
                    kept += 1
                    difficulty = previous
                else:
                    difficulty = low + (high - low - 1) * (number - 1) // 25
                    if previous is not None:
                        rerated += 1
                    else:
                        added += 1
                result.append({**puzzle, "difficulty": difficulty, "estimatedComplexity": stats["score"]})
            print(category, low, len(group), kept, rerated, added,
                  median(s["score"] for _, s in group) if group else "-",
                  median(s["turns"] for _, s in group) if group else "-",
                  sum(s["sacrifice"] for _, s in group))
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("verified", type=Path, nargs="+")
    args = parser.parse_args()
    index = json.loads((ROOT / "index.json").read_text())
    existing = [json.loads((ROOT / category / (entry["id"] + ".json")).read_text())
                for category, entries in index.items() for entry in entries]
    candidates = [puzzle for file in args.verified for puzzle in json.loads(file.read_text())]
    args.output.write_text(json.dumps(curate(existing, candidates)))
