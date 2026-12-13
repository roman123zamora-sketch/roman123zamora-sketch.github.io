"""Cross-check staged tactical material proofs using a local UCI engine."""
import argparse
from concurrent.futures import ProcessPoolExecutor
from importlib import import_module
import json
from pathlib import Path

import chess.engine

publisher = import_module("publish-bank-expansion")
taxonomy = publisher.taxonomy


def continuation_holds(engine, board, move, solver, target, nodes):
    child = board.copy()
    child.push(move)
    result = engine.analyse(child, chess.engine.Limit(nodes=nodes))
    score = result["score"].pov(solver)
    if score.is_mate() or score.score() < 65:
        return None
    balances = [publisher.balance(child, solver)]
    for reply in result.get("pv", ()):
        child.push(reply)
        balances.append(publisher.balance(child, solver))
    if any(min(balances[i:]) >= target for i in range(0, min(7, len(balances) - 1), 2)):
        return score.score()
    return None


def screen(chunk, executable, nodes):
    accepted = []
    with chess.engine.SimpleEngine.popen_uci(executable) as engine:
        for puzzle in chunk:
            board = taxonomy.position(puzzle["origin"])
            solver = board.turn
            target = publisher.balance(board, solver) + puzzle["gain"]
            move = publisher.as_move(puzzle["line"][0])
            score = continuation_holds(engine, board, move, solver, target, nodes)
            if score is None:
                continue
            puzzle["steps"][0]["alternatives"] = [
                branch for branch in puzzle["steps"][0].get("alternatives", [])
                if continuation_holds(engine, board, publisher.as_move(branch["line"][0]), solver, target, nodes) is not None
            ]
            puzzle["verification"]["crosscheck"] = {
                "engine": engine.id.get("name", "UCI engine"), "nodes": nodes, "evaluation": score
            }
            accepted.append(puzzle)
    return accepted


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("engine")
    parser.add_argument("output", type=Path)
    parser.add_argument("staging", type=Path, nargs="+")
    parser.add_argument("--already-reviewed", type=Path, nargs="*", default=[])
    parser.add_argument("--jobs", type=int, default=2)
    parser.add_argument("--nodes", type=int, default=9500)
    args = parser.parse_args()
    staged = {}
    for path in args.staging:
        staged.update({puzzle["id"]: puzzle for puzzle in json.loads(path.read_text())})
    examined = {puzzle["id"] for path in args.already_reviewed for puzzle in json.loads(path.read_text())}
    candidates = [puzzle for identifier, puzzle in staged.items() if identifier not in examined]
    with ProcessPoolExecutor(args.jobs) as pool:
        batches = [pool.submit(screen, candidates[i::args.jobs], args.engine, args.nodes) for i in range(args.jobs)]
        passed = [puzzle for batch in batches for puzzle in batch.result()]
    args.output.write_text(json.dumps(passed))
    print(f"Cross-checked {len(candidates)} Material candidates. Retained {len(passed)}.")


if __name__ == "__main__":
    main()
