"""Audit saved puzzle lines, tactical overlap, and solver piece involvement."""
import argparse
from collections import Counter, defaultdict
from importlib import import_module
import json
from pathlib import Path

import chess

publisher = import_module("publish-bank-expansion")
taxonomy = publisher.taxonomy


def trace(board, puzzle):
    """Track the pieces that move and the pieces that support the finish."""
    solver = board.turn
    origins = {square: square for square, piece in board.piece_map().items() if piece.color == solver}
    moved, supported = set(), set()
    events = []
    mates = []
    for index, record in enumerate(puzzle["line"]):
        move = publisher.as_move(record)
        assert move in board.legal_moves
        if board.turn == solver:
            mates_here = [candidate.uci() for candidate in board.legal_moves
                          if board.gives_check(candidate) and taxonomy.board_after(board, candidate).is_checkmate()]
            if mates_here:
                mates.append({"turn": index // 2 + 1, "moves": mates_here})
            piece = board.piece_type_at(move.from_square)
            events.append((piece, board.piece_type_at(move.to_square) or 0,
                           move.promotion or 0, board.gives_check(move), board.is_en_passant(move)))
            original = origins.pop(move.from_square)
            origins[move.to_square] = original
            moved.add(original)
            if board.is_castling(move):
                rank = chess.square_rank(move.from_square)
                rook_file, target = (7, 5) if chess.square_file(move.to_square) == 6 else (0, 3)
                rook = origins.pop(chess.square(rook_file, rank))
                origins[chess.square(target, rank)] = rook
                moved.add(rook)
        elif board.is_en_passant(move):
            captured = move.to_square - 8 if board.turn else move.to_square + 8
            origins.pop(captured, None)
        else:
            origins.pop(move.to_square, None)
        board.push(move)
        if board.is_checkmate() and board.turn != solver:
            king = board.king(board.turn)
            for square in chess.SquareSet(chess.BB_KING_ATTACKS[king] | chess.BB_SQUARES[king]):
                for source in board.attackers(solver, square):
                    if source in origins:
                        supported.add(origins[source])
    return events, moved | supported, mates


def check_playback(board, steps, line, category):
    assert steps and len(line) == 2 * len(steps) - 1
    branches = 0
    for index, step in enumerate(steps):
        move = publisher.as_move(step["move"])
        assert move == publisher.as_move(line[index * 2]) and move in board.legal_moves
        assert move in set(map(publisher.as_move, step["legal"]))
        for branch in step.get("alternatives", []):
            branches += 1 + check_playback(board.copy(), branch["steps"], branch["line"], category)
        board.push(move)
        if index + 1 < len(steps):
            assert publisher.snapshot(board, step["afterMove"])
            reply = publisher.as_move(step["response"])
            assert reply == publisher.as_move(line[index * 2 + 1]) and reply in board.legal_moves
            board.push(reply)
        assert publisher.snapshot(board, step["position"])
    if category == "checkmate":
        assert board.is_checkmate()
    return branches


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    index = json.loads((publisher.ASSETS / "index.json").read_text())
    buckets = defaultdict(list)
    sizes = Counter()
    participation = Counter()
    colors = Counter()
    stages = Counter()
    structures = Counter()
    lengths = Counter()
    repetitions, mates, invalid = [], [], []
    exact_layouts = {}
    exact_matches = []
    alternate_branches = 0
    for category in publisher.CATEGORIES:
        for challenge, entries in ((False, index[category]), (True, index["challenge"][category])):
            for entry in entries:
                puzzle = publisher.read_puzzle(category, entry)
                board = taxonomy.position(puzzle["origin"])
                sizes["challenge" if challenge else category] += 1
                try:
                    tags = set(taxonomy.motifs(puzzle))
                    events, pieces, immediate = trace(board.copy(), puzzle)
                    alternate_branches += check_playback(board.copy(), puzzle["steps"], puzzle["line"], category)
                except (AssertionError, ValueError, KeyError):
                    invalid.append(entry["id"])
                    continue
                layout = publisher.fingerprints(board)[0]
                if layout in exact_layouts:
                    exact_matches.append([exact_layouts[layout], entry["id"]])
                else:
                    exact_layouts[layout] = entry["id"]
                if category == "material" and immediate:
                    mates.append({"id": entry["id"], "challenge": challenge, "positions": immediate})
                stage, context = publisher.context(board, tags)
                colors[puzzle["side"]] += 1
                stages[stage] += 1
                structures.update(context)
                lengths[str(len(events)) if challenge else "regular"] += 1
                if len(events) >= 3:
                    participation[str(len(pieces))] += 1
                if not events:
                    continue
                direct = publisher.position_set(board)
                reflected = publisher.position_set(board, True)
                key = (category, len(events), events[0])
                for previous, previous_board, previous_events, previous_tags, previous_stage in buckets[key]:
                    if stage != previous_stage or not (tags & previous_tags or tags == previous_tags):
                        continue
                    if len(events) > 1 and events[1] != previous_events[1]:
                        continue
                    similarity = max(len(setup & previous_board) / len(setup | previous_board)
                                     for setup in (direct, reflected))
                    if similarity >= .87:
                        repetitions.append({"ids": [previous, entry["id"]], "similarity": round(similarity, 3)})
                buckets[key].append((entry["id"], direct, events, tags, stage))
    report = {"counts": sizes, "side": colors, "stages": stages, "structures": structures,
              "challengeLengths": dict((length, count) for length, count in lengths.items() if length != "regular"),
              "threePlusSolverTurnsPiecesInvolved": participation, "invalid": invalid,
              "materialMateInOne": mates, "relatedPositions": repetitions,
              "exactOrMirroredLayouts": exact_matches, "alternateBranchesReplayed": alternate_branches}
    args.output.write_text(json.dumps(report, indent=2) + "\n")
    print(f"Audited {sum(sizes.values())} positions: {len(invalid)} invalid, {len(mates)} material lines with mate in one, "
          f"{len(repetitions)} closely related pairs.")


if __name__ == "__main__":
    main()
