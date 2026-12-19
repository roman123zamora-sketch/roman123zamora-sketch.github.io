local function position(board, options)
 local result={board=board,turn="w",castling={},halfmove=0,fullmove=1,history={},positions={}}
 for key,value in pairs(options or {}) do result[key]=value end
 result.positions[Chess.positionKey(result)]=1
 return result
end

local function legal(state,from,to,promotion)
 for _,move in ipairs(Chess.legalMoves(state,from)) do
  if move.to==to and move.promotion==promotion then return move end
 end
end

local function play(state,from,to,promotion)
 return Chess.apply(state,assert(legal(state,from,to,promotion),from.."-"..to))
end

local function perft(state,depth)
 if depth==0 then return 1 end
 local nodes=0
 for _,move in ipairs(Chess.allLegal(state)) do
  nodes+=perft(Chess.searchApply(state,move),depth-1)
 end
 return nodes
end
local start=Chess.initial()
assert(perft(start,1)==20 and perft(start,2)==400 and perft(start,3)==8902)
assert(start.board.e1=="wK" and start.board.d1=="wQ" and start.board.e8=="bK")
assert(not legal(start,"a2","h3"))

local castle=position({e1="wK",h1="wR",e8="bK"},{castling={wK=true}})
assert(play(castle,"e1","g1").board.f1=="wR")
castle.board.f8="bR"
assert(not legal(castle,"e1","g1"))
castle.board.f8=nil; castle.board.h1=nil
assert(not legal(castle,"e1","g1"))
local queenSide=position({e1="wK",a1="wR",b1="wN",e8="bK"},{castling={wQ=true}})
assert(not legal(queenSide,"e1","c1"))

local ep=position({e1="wK",e8="bR",a8="bK",e5="wP",d5="bP"},{ep="d6"})
assert(not legal(ep,"e5","d6"))
local key=Chess.positionKey(ep)
ep.ep=nil
assert(key==Chess.positionKey(ep))
ep.board.e8=nil; ep.ep="d6"
local capture=play(ep,"e5","d6")
assert(capture.board.d6=="wP" and not capture.board.d5)
key=Chess.positionKey(ep)
ep.ep=nil
assert(key~=Chess.positionKey(ep))

local promotion=position({h1="wK",h8="bK",a7="wP"})
for _,piece in ipairs({"Q","R","B","N"}) do
 assert(play(promotion,"a7","a8",piece).board.a8=="w"..piece)
end

-- The puzzle generator's scratch-board check detector must agree with
-- fully applying each move, including moves that change multiple squares.
local rookCastle=position({e1="wK",h1="wR",f8="bK"},{castling={wK=true}})
local discoveredEp=position({a1="wK",a5="wR",d5="bP",e5="wP",h5="bK"},{ep="d6"})
local knightPromotion=position({h1="wK",c7="bK",a7="wP"})
assert(Chess.checkingMoveTester(rookCastle)(assert(legal(rookCastle,"e1","g1"))))
assert(Chess.checkingMoveTester(discoveredEp)(assert(legal(discoveredEp,"e5","d6"))))
assert(Chess.checkingMoveTester(knightPromotion)(assert(legal(knightPromotion,"a7","a8","N"))))
for _,sample in ipairs({start,rookCastle,discoveredEp,knightPromotion,promotion}) do
 local check=Chess.checkingMoveTester(sample)
 local original=Chess.positionKey(sample)
 for _,move in ipairs(Chess.allLegal(sample)) do
  local child=Chess.searchApply(sample,move)
  assert(check(move)==Chess.inCheck(child,child.turn),move.from.."-"..move.to)
 end
 assert(Chess.positionKey(sample)==original)
end

local mate=position({h8="bK",g7="wQ",f6="wK"},{turn="b",halfmove=150})
assert(Chess.status(mate)=="checkmate")
assert(Chess.status(position({h8="bK",f7="wQ",f6="wK"},{turn="b"}))=="stalemate")
assert(Chess.status(position({a1="wK",h8="bK",c1="wB"}))=="draw")
assert(Chess.insufficientMaterial(position({a1="wK",h8="bK",c1="wB",f8="bB"})))
assert(not Chess.insufficientMaterial(position({a1="wK",h8="bK",c1="wB",c8="bB"})))
assert(not Chess.insufficientMaterial(position({a1="wK",h8="bK",c1="wN",d1="wN"})))

local counter=position({a1="wK",h8="bK",c1="wR"},{halfmove=99})
assert(not Chess.claimReason(counter))
assert(Chess.claimReason(counter,legal(counter,"c1","c2"))=="50-move rule")
counter.halfmove=100
assert(Chess.claimReason(counter)=="50-move rule" and Chess.status(counter)=="playing")
counter.halfmove=150
local status,reason=Chess.status(counter)
assert(status=="draw" and reason=="75-move rule")

local state=start
for cycle=1,4 do
 state=play(state,"g1","f3")
 state=play(state,"g8","f6")
 state=play(state,"f3","g1")
 if cycle==2 then
  assert(Chess.mayClaimWithMove(state))
  assert(Chess.claimReason(state,legal(state,"f6","g8"))=="Threefold repetition")
 end
 state=play(state,"f6","g8")
 if cycle==2 then assert(Chess.claimReason(state)=="Threefold repetition" and Chess.status(state)=="playing") end
end
status,reason=Chess.status(state)
assert(status=="draw" and reason=="Fivefold repetition")
assert(Chess.initial().positions[Chess.positionKey(start)]==1)

-- Kiwipete exercises open lines, castling and tactical king-safety checks.
local kiwiBoard={
 a8="bR",e8="bK",h8="bR",
 a7="bP",c7="bP",d7="bP",e7="bQ",f7="bP",g7="bB",
 a6="bB",b6="bN",e6="bP",f6="bN",g6="bP",
 d5="wP",e5="wN",b4="bP",e4="wP",c3="wN",f3="wQ",h3="bP",
 a2="wP",b2="wP",c2="wP",d2="wB",e2="wB",f2="wP",g2="wP",h2="wP",
 a1="wR",e1="wK",h1="wR"
}
local kiwi=position(kiwiBoard,{castling={wK=true,wQ=true,bK=true,bQ=true}})
assert(perft(kiwi,1)==48 and perft(kiwi,2)==2039 and perft(kiwi,3)==97862)

-- A black knight blocks the bishop's ray but cannot move away from its king.
local bishopPin=position({a1="wK",c4="wB",f7="bN",g8="bK"},{turn="b"})
assert(not Chess.inCheck(bishopPin,"b") and Chess.public(bishopPin).status=="playing")
local bishopAttacks=Chess.attacksFrom(bishopPin,"c4")
assert(table.find(bishopAttacks,"f7") and not table.find(bishopAttacks,"g8"))
assert(#Chess.legalMoves(bishopPin,"f7")==0)
assert(table.find(Chess.attacksFrom(bishopPin,"f7"),"e5"))
local opened=play(position({a1="wK",c4="wB",f7="wN",g8="bK"}),"f7","h6")
assert(Chess.inCheck(opened,"b") and Chess.public(opened).status=="check")

local interpose=position({a1="wK",c4="wB",d8="bN",g8="bK"},{turn="b"})
assert(Chess.inCheck(interpose,"b"))
local blocked=play(interpose,"d8","f7")
assert(not Chess.inCheck(blocked,"b"))

local rookPin=position({a1="wK",e1="wR",e7="bR",e8="bK"},{turn="b"})
assert(not legal(rookPin,"e7","d7"))
assert(not Chess.inCheck(play(rookPin,"e7","e4"),"b"))
assert(play(rookPin,"e7","e1").board.e1=="bR")

-- A king cannot move into an attack from a pinned piece.
local pinnedAttack=position({d4="wK",f1="wR",f7="bN",f8="bK"})
assert(not legal(pinnedAttack,"d4","e5"))
local doubleCheck=play(position({a1="wK",c4="wB",f7="wR",g8="bK",b8="bR"}),"f7","g7")
assert(Chess.status(doubleCheck)=="check")
for _,from in ipairs({"c4","g7"}) do
 assert(table.find(Chess.attacksFrom(doubleCheck,from),"g8"))
end
for _,move in ipairs(Chess.allLegal(doubleCheck)) do assert(move.from=="g8") end

-- Ordinary captures for every piece, including a safe king capture.
for _,sample in ipairs({
 {"wP","d4","e5"}, {"wN","d4","f5"}, {"wB","d4","g7"},
 {"wR","d4","d7"}, {"wQ","d4","a7"}, {"wK","d4","d5"}
}) do
 local piece,from,to=table.unpack(sample)
 local board={a1="wK",h8="bK",[from]=piece,[to]="bP"}
 if piece=="wK" then board.a1=nil end
 local capture=play(position(board),from,to)
 assert(capture.board[to]==piece and capture.board[from]==nil)
end

-- Custom challenges may start with the side to move in check, but cannot
-- start with adjacent kings, a pawn on a promotion rank, or a waiting king in check.
local checkedBoard={h1="wK",e1="wR",e8="bK"}
local checkedSetup=assert(Chess.customPosition({board=checkedBoard,turn="b"}))
assert(Chess.inCheck(checkedSetup,"b") and not Chess.inCheck(checkedSetup,"w"))
local badBoard,badReason=Chess.customPosition({board=checkedBoard,turn="w"})
assert(not badBoard and string.find(badReason,"side to move"))
badBoard,badReason=Chess.customPosition({board={e1="wK",f2="bK"},turn="w"})
assert(not badBoard and string.find(badReason,"next to"))
badBoard,badReason=Chess.customPosition({board={h1="wK",h8="bK",d8="wP"},turn="b"})
assert(not badBoard and string.find(badReason,"promoted"))
assert(not Chess.hasMatingPiece(checkedSetup,"b"))
assert(Chess.hasMatingPiece(checkedSetup,"w"))
