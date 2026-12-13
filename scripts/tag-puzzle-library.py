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
    board.fullmove_number = origin.get("fullmove", 1)
    board.halfmove_clock = origin.get("halfmove", 0)
    for right, square in (("wK", chess.H1), ("wQ", chess.A1), ("bK", chess.H8), ("bQ", chess.A8)):
        if origin.get("castling", {}).get(right):
            board.castling_rights |= chess.BB_SQUARES[square]
    if origin.get("ep"):
        board.ep_square = chess.parse_square(origin["ep"])
    return board


def board_after(board, move):
    result = board.copy(stack=False)
    result.push(move)
    return result


def can_win_piece(board, square, prices):
    for capture in board.generate_legal_captures(to_mask=chess.BB_SQUARES[square]):
        after = board_after(board, capture)
        if prices[board.piece_type_at(square)] > prices[board.piece_type_at(capture.from_square)] or not any(
                after.generate_legal_captures(to_mask=chess.BB_SQUARES[square])):
            return True
    return False


def following_king_retreat(board, before, move, puzzle, ply):
    if ply + 2 >= len(puzzle["line"]):
        return False
    opposing = board.king(board.turn)
    if opposing is None:
        return False
    file, rank = chess.square_file(move.to_square), chess.square_rank(move.to_square)
    other_file, other_rank = chess.square_file(opposing), chess.square_rank(opposing)
    if (abs(file - other_file), abs(rank - other_rank)) not in ((0, 2), (2, 0)):
        return False
    if before.piece_at(move.to_square) or board.is_check():
        return False
    reply, advance = puzzle["line"][ply + 1:ply + 3]
    retreat = chess.parse_square(reply["to"])
    next_square = chess.parse_square(advance["to"])
    return (chess.parse_square(reply["from"]) == opposing and advance["from"] == chess.square_name(move.to_square)
            and chess.square_distance(retreat, move.to_square) > 2
            and chess.square_distance(next_square, opposing) < 2)


def mate_threat_survived(board, preferred):
    opponent = board.turn
    probe = board.copy(stack=False)
    probe.turn = not opponent
    probe.ep_square = None
    if probe.is_check():
        return False
    threat = next((move for move in probe.legal_moves if probe.gives_check(move) and
                   board_after(probe, move).is_checkmate()), None)
    if not threat:
        return False
    for other in board.legal_moves:
        if other == preferred or board.gives_check(other):
            continue
        child = board_after(board, other)
        if child.is_legal(threat) and board_after(child, threat).is_checkmate():
            return True
    return False


def motifs(puzzle):
    board = position(puzzle["origin"])
    solver = board.turn
    tags = set()
    nonpawns = {piece.piece_type for piece in board.piece_map().values()} - {chess.KING, chess.PAWN}
    if len(board.piece_map()) <= 14:
        endgames = {frozenset(): "pawn-endgame", frozenset({chess.KNIGHT}): "knight-endgame",
                    frozenset({chess.BISHOP}): "bishop-endgame", frozenset({chess.BISHOP, chess.KNIGHT}): "bishop-knight",
                    frozenset({chess.ROOK}): "rook-endgame", frozenset({chess.QUEEN}): "queen-endgame"}
        endgame = endgames.get(frozenset(nonpawns), "mixed-endgame")
        if endgame == "bishop-knight":
            armies = [{p.piece_type for p in board.piece_map().values() if p.color == c} - {chess.KING, chess.PAWN}
                      for c in chess.COLORS]
            if {frozenset(army) for army in armies} != {frozenset({chess.BISHOP}), frozenset({chess.KNIGHT})}:
                endgame = "mixed-endgame"
        tags.add(endgame)
        if puzzle["category"] == "checkmate" and len(board.pieces(chess.KING, not solver)) == sum(
                piece.color != solver for piece in board.piece_map().values()):
            tags.add("basic-mate")
    initial_nonpawns = len(nonpawns)
    prices = {chess.PAWN: 1, chess.KNIGHT: 3, chess.BISHOP: 3, chess.ROOK: 5, chess.QUEEN: 9, chess.KING: 100}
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
        if (ply == 0 and checks and not was_checked and len(puzzle["line"]) >= 3
                and mate_threat_survived(before, move)):
            tags.add("counterattack")
        if move.promotion:
            tags.add("promotion")
            if move.promotion != chess.QUEEN:
                tags.add("underpromotion")
        if mover.piece_type == chess.KING and not nonpawns and following_king_retreat(board, before, move, puzzle, ply):
            tags.add("opposition")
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
        targets = {sq for sq in fresh if board.color_at(sq) == board.turn}
        following = puzzle["line"][ply + 2] if ply + 2 < len(puzzle["line"]) else None
        meaningful_targets = {
            sq for sq in targets if prices[board.piece_type_at(sq)] >= prices[mover.piece_type]
            or not board.attackers(board.turn, sq)
        }
        if (len(meaningful_targets) >= 2 and meaningful_targets - previous and following and
                chess.parse_square(following["from"]) == move.to_square and
                chess.parse_square(following["to"]) in meaningful_targets):
            tags.add("fork")
        king = board.king(board.turn)
        if king is not None and mover.piece_type in (chess.BISHOP, chess.ROOK, chess.QUEEN):
            if any(sq not in enemy_pins and board.is_pinned(board.turn, sq) and
                   chess.between(move.to_square, king) & chess.BB_SQUARES[sq] for sq in targets):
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
            follow = chess.Move.from_uci(following["from"] + following["to"] + (following.get("promotion") or "").lower())
            if next_capture and next_capture.color != solver:
                if victim and target != move.to_square and target in before.attacks(move.to_square):
                    if move.to_square not in next_board.attackers(not solver, target):
                        tags.add("remove-defender")
                        if victim.piece_type == chess.PAWN and next_capture.piece_type == chess.PAWN:
                            tags.add("undermining")
                if (next_from == move.to_square and next_capture.piece_type in (chess.QUEEN, chess.ROOK)
                        and target in fresh and target not in previous
                        and response.from_square != target and board.piece_at(target) == next_capture):
                    escapes = list(board.generate_legal_moves(from_mask=chess.BB_SQUARES[target]))
                    if not escapes or all(can_win_piece(board_after(board, escape), escape.to_square, prices) for escape in escapes):
                        tags.add("trap")
                responder = board.piece_at(response.from_square)
                if (responder and responder.piece_type != chess.KING and
                        target in board.attacks(response.from_square) and
                        response.to_square not in next_board.attackers(not solver, target) and
                        (checks or response.to_square == move.to_square)):
                    tags.add("deflection")
                    if (response.to_square == move.to_square and target in before.attacks(response.from_square)
                            and before.attackers(not solver, target) == chess.SquareSet([response.from_square])
                            and target in fresh and target != move.to_square
                            and prices[next_capture.piece_type] >= 3):
                        tags.add("overload")
                if (next_from != move.to_square and before.piece_at(next_from) and
                        target not in before.attacks(next_from) and target in board.attacks(next_from)
                        and move.from_square in chess.SquareSet(chess.between(next_from, target))):
                    tags.add("discovered")
                slider = before.piece_at(next_from)
                if slider and slider.piece_type in (chess.ROOK, chess.BISHOP, chess.QUEEN):
                    screen = chess.between(next_from, target) & before.occupied
                    if (screen == chess.BB_SQUARES[move.to_square] and victim and victim.color != solver
                            and response.to_square != move.to_square and target in next_board.attacks(next_from)
                            and (checks or move.promotion)):
                        tags.add("x-ray")
                if (next_from != move.to_square and response.to_square != move.to_square and
                        any(slider in before.attackers(not solver, target) and
                            move.to_square in chess.SquareSet(chess.between(slider, target))
                            and slider not in next_board.attackers(not solver, target)
                            for slider in before.pieces(chess.ROOK, not solver) |
                            before.pieces(chess.BISHOP, not solver) | before.pieces(chess.QUEEN, not solver))):
                    tags.add("interference")
            if (checks and response.to_square == move.to_square and board.piece_type_at(response.from_square) == chess.KING
                    and next_board.is_legal(follow) and next_board.gives_check(follow)):
                tags.add("attraction")
        if len(puzzle["line"]) > ply + 1:
            reply = puzzle["line"][ply + 1]
            material = {chess.PAWN: 1, chess.KNIGHT: 3, chess.BISHOP: 3, chess.ROOK: 5, chess.QUEEN: 9, chess.KING: 99}
            if reply["to"] == chess.square_name(move.to_square):
                if material[mover.piece_type] - (material[victim.piece_type] if victim else 0) >= 2:
                    tags.add("sacrifice")
                    if (victim and before.attackers(not solver, move.from_square)
                            and material[mover.piece_type] > material[victim.piece_type] and following
                            and following["to"] == reply["to"]):
                        tags.add("desperado")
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
                if board.fullmove_number <= 8 and mover.piece_type == chess.QUEEN and move.to_square == scholar_square and victim and victim.piece_type == chess.PAWN and board.attackers(solver, scholar_square) & board.pieces(chess.BISHOP, solver):
                    tags.add("scholars")
    if puzzle["category"] == "checkmate":
        assert board.is_checkmate(), puzzle["id"]
        size = len(puzzle["steps"])
        tags.add("mate-1" if size == 1 else "mate-2" if size == 2 else "mate-3")
    if len(promotion_sides) == 2:
        tags.add("race")
    if len(board.piece_map()) <= 10 and len(puzzle["origin"]["board"]) >= 14:
        tags.add("transition")
    tactics = tags & {"pin", "fork", "skewer", "discovered", "sacrifice", "promotion", "countercheck",
                      "pawn-break", "deflection", "attraction", "remove-defender", "interference", "clearance",
                      "zwischenzug", "defense", "counterattack", "overload", "x-ray", "trap", "desperado", "undermining"}
    if initial_nonpawns > 1 and len(puzzle["steps"]) >= 2 and len(tactics) >= 2:
        tags.add("mixed")
    return sorted(tags)


def main():
    index = json.loads((ASSETS / "index.json").read_text())
    output = ROOT / "game/puzzle-tags.js"
    previous = output.read_text()
    stored = json.loads(previous[previous.index("{"):previous.rindex("}") + 1])
    data = {row["id"]: stored[row["id"]] for rows in index.get("challenge", {}).values()
            for row in rows if row["id"] in stored}
    for category in ("checkmate", "material"):
        for row in index[category]:
            puzzle = json.loads((ASSETS / category / (row["id"] + ".json")).read_text())
            data[row["id"]] = motifs(puzzle)
    output.write_text("// Generated with scripts/tag-puzzle-library.py.\nexport const puzzleTags = "
                      + json.dumps(data, separators=(",", ":"), sort_keys=True) + ";\n")
    print(f"Tagged {len(data)} puzzles.")


if __name__ == "__main__":
    main()
