"""Derive conservative puzzle filters from legal play. Requires python-chess."""
import json
from pathlib import Path

import chess

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets/puzzles"


def position(origin):
    board = chess.Board.empty()
    for square, symbol in origin["board"].items():
        board.set_piece_at(chess.parse_square(square), chess.Piece.from_symbol(
            symbol[1] if symbol[0] == "w" else symbol[1].lower()))
    board.turn = origin["turn"] == "w"
    for right, square in (("wK", chess.H1), ("wQ", chess.A1), ("bK", chess.H8), ("bQ", chess.A8)):
        if origin.get("castling", {}).get(right):
            board.castling_rights |= chess.BB_SQUARES[square]
    if origin.get("ep"):
        board.ep_square = chess.parse_square(origin["ep"])
    return board


def motifs(puzzle):
    board = position(puzzle["origin"])
    solver = board.turn
    tags = set()
    nonpawns = {piece.piece_type for piece in board.piece_map().values()} - {chess.KING, chess.PAWN}
    if len(board.piece_map()) <= 12:
        endgames = {frozenset(): "pawn-endgame", frozenset({chess.KNIGHT}): "knight-endgame",
                    frozenset({chess.BISHOP}): "bishop-endgame", frozenset({chess.BISHOP, chess.KNIGHT}): "bishop-knight",
                    frozenset({chess.ROOK}): "rook-endgame", frozenset({chess.QUEEN}): "queen-endgame"}
        tags.add(endgames.get(frozenset(nonpawns), "mixed-endgame"))
        if puzzle["category"] == "checkmate" and len(board.pieces(chess.KING, not solver)) == sum(
                piece.color != solver for piece in board.piece_map().values()):
            tags.add("basic-mate")
    initial_nonpawns = len(nonpawns)
    promotion_sides = set()
    for ply, recorded in enumerate(puzzle["line"]):
        move = chess.Move.from_uci(recorded["from"] + recorded["to"] + (recorded.get("promotion") or "").lower())
        assert board.is_legal(move), (puzzle["id"], ply, move)
        player = board.turn == solver
        mover = board.piece_at(move.from_square)
        victim = board.piece_at(move.to_square)
        previous = set(board.attacks(move.from_square))
        enemy_pins = {sq for sq in chess.SQUARES if board.piece_at(sq) and
                      board.color_at(sq) != solver and board.is_pinned(not solver, sq)} if player else set()
        before = board.copy(stack=False)
        was_checked = board.is_check()
        pawn_break = (mover.piece_type == chess.PAWN and victim and victim.piece_type == chess.PAWN
                      and chess.square_rank(move.to_square) in range(2, 6))
        board.push(move)
        if move.promotion:
            promotion_sides.add(mover.color)
        if not player:
            continue
        checks = board.checkers()
        if checks and move.to_square not in checks:
            tags.add("discovered")
        if len(checks) > 1:
            tags.update(("double-check", "discovered"))
        if was_checked and not checks:
            tags.add("defense")
            if "basic-mate" in tags or len(board.piece_map()) <= 12:
                tags.add("endgame-defense")
        if was_checked and checks:
            tags.add("countercheck")
        if move.promotion:
            tags.add("promotion")
            if move.promotion != chess.QUEEN:
                tags.add("underpromotion")
        if pawn_break and not any(chess.square_file(sq) == chess.square_file(move.from_square)
                                  for sq in board.pieces(chess.PAWN, solver)):
            tags.add("pawn-break")
        if mover.piece_type == chess.PAWN and not move.promotion and len(board.piece_map()) <= 12:
            file = chess.square_file(move.to_square)
            rank = chess.square_rank(move.to_square)
            if not any(abs(chess.square_file(sq) - file) <= 1 and
                       (chess.square_rank(sq) > rank if solver else chess.square_rank(sq) < rank)
                       for sq in board.pieces(chess.PAWN, not solver)):
                tags.add("passer")
        fresh = set(board.attacks(move.to_square))
        targets = {sq for sq in fresh if board.color_at(sq) == board.turn and
                   board.piece_type_at(sq) != chess.PAWN}
        following = puzzle["line"][ply + 2] if ply + 2 < len(puzzle["line"]) else None
        if len(targets) >= 2 and targets - previous and following and chess.parse_square(following["from"]) == move.to_square and chess.parse_square(following["to"]) in targets:
            tags.add("fork")
        if any(board.is_pinned(board.turn, sq) and sq not in enemy_pins for sq in targets):
            tags.add("pin")
        if following:
            reply = puzzle["line"][ply + 1]
            response = chess.Move.from_uci(reply["from"] + reply["to"] + (reply.get("promotion") or "").lower())
            next_board = board.copy(stack=False)
            if next_board.is_legal(response):
                next_board.push(response)
            target = chess.parse_square(following["to"])
            next_from = chess.parse_square(following["from"])
            next_piece = next_board.piece_at(next_from)
            next_capture = next_board.piece_at(target)
            moved_king = board.king(not solver)
            if checks and mover.piece_type in (chess.ROOK, chess.BISHOP, chess.QUEEN) and next_from == move.to_square and next_capture and moved_king is not None:
                if chess.between(move.to_square, target) & chess.BB_SQUARES[moved_king] and response.from_square == moved_king:
                    tags.add("skewer")
            if next_from != move.to_square and next_piece and next_capture and response.to_square != move.from_square:
                if target == move.from_square or (next_piece.piece_type in (chess.QUEEN, chess.ROOK, chess.BISHOP)
                   and chess.between(next_from, target) & chess.BB_SQUARES[move.from_square]):
                    tags.add("clearance")
            if ply > 0 and checks:
                preceding = puzzle["line"][ply - 1]
                recapture = chess.parse_square(preceding["to"])
                if target == recapture and move.to_square != recapture and next_capture:
                    # Confirm the preceding move was actually a capture.
                    if ply > 1 and puzzle["steps"][(ply - 2) // 2].get("afterMove", {}).get("board", {}).get(preceding["to"]):
                        tags.add("zwischenzug")
            if victim and next_capture and target != move.to_square and victim.piece_type != chess.KING and target in before.attacks(move.to_square):
                if next_capture.color != solver and response.to_square != target:
                    tags.add("remove-defender")
        if len(puzzle["line"]) > ply + 1:
            reply = puzzle["line"][ply + 1]
            material = {chess.PAWN: 1, chess.KNIGHT: 3, chess.BISHOP: 3, chess.ROOK: 5, chess.QUEEN: 9, chess.KING: 99}
            if reply["to"] == chess.square_name(move.to_square):
                if material[mover.piece_type] - (material[victim.piece_type] if victim else 0) >= 2:
                    tags.add("sacrifice")
        if board.is_checkmate() and puzzle["category"] == "checkmate":
            king = board.king(board.turn)
            if king is not None:
                rank = chess.square_rank(king)
                if mover.piece_type in (chess.ROOK, chess.QUEEN) and rank == (7 if solver else 0) and chess.square_rank(move.to_square) == rank:
                    front = rank + (-1 if solver else 1)
                    if all(board.color_at(chess.square(f, front)) == board.turn for f in range(max(0, chess.square_file(king)-1), min(8, chess.square_file(king)+2))):
                        tags.add("back-rank")
                if mover.piece_type == chess.KNIGHT and all(board.color_at(sq) == board.turn for sq in chess.SquareSet(chess.BB_KING_ATTACKS[king])):
                    tags.add("smothered")
                if mover.piece_type == chess.ROOK and king in (chess.A1, chess.H1, chess.A8, chess.H8):
                    guards = board.attackers(solver, move.to_square) & board.pieces(chess.KNIGHT, solver)
                    if any(all(sq == move.to_square or sq in board.attacks(guard) or sq in board.attacks(move.to_square)
                               for sq in chess.SquareSet(chess.BB_KING_ATTACKS[king])) for guard in guards):
                        tags.add("arabian")
                scholar_square = chess.F7 if solver else chess.F2
                if mover.piece_type == chess.QUEEN and move.to_square == scholar_square and victim and victim.piece_type == chess.PAWN and board.attackers(solver, scholar_square) & board.pieces(chess.BISHOP, solver):
                    tags.add("scholars")
    if puzzle["category"] == "checkmate":
        assert board.is_checkmate(), puzzle["id"]
        size = len(puzzle["steps"])
        tags.add("mate-1" if size == 1 else "mate-2" if size == 2 else "mate-3")
    if len(promotion_sides) == 2:
        tags.add("race")
    if len(board.piece_map()) <= 10 and len(puzzle["origin"]["board"]) >= 14:
        tags.add("transition")
    tactics = tags & {"pin", "fork", "discovered", "sacrifice", "promotion", "countercheck", "pawn-break"}
    if initial_nonpawns > 1 and len(puzzle["steps"]) >= 3 and len(tactics) >= 2:
        tags.add("mixed")
    return sorted(tags)


def main():
    index = json.loads((ASSETS / "index.json").read_text())
    data = {}
    for category in ("checkmate", "material"):
        for row in index[category] + index.get("challenge", {}).get(category, []):
            puzzle = json.loads((ASSETS / category / (row["id"] + ".json")).read_text())
            data[row["id"]] = motifs(puzzle)
    output = ROOT / "game/puzzle-tags.js"
    output.write_text("// Generated with scripts/tag-puzzle-library.py.\nexport const puzzleTags = "
                      + json.dumps(data, separators=(",", ":"), sort_keys=True) + ";\n")
    print(f"Tagged {len(data)} puzzles.")


if __name__ == "__main__":
    main()
