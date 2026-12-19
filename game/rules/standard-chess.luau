-- Standard chess rules module. Board keys use fixed algebraic square names.
local Engine = {}
local files = "abcdefgh"
local squares, coordinates = {}, {}
for file=1,8 do
 squares[file]={}
 for rank=1,8 do
  local square=string.sub(files,file,file)..rank
  squares[file][rank]=square
  coordinates[square]={file,rank}
 end
end
local function xy(square)
 local point=coordinates[square]
 return point[1],point[2]
end
local function sq(file,rank)
 local column=squares[file]
 return column and column[rank]
end
local straight={{1,0},{-1,0},{0,1},{0,-1}}
local diagonal={{1,1},{1,-1},{-1,1},{-1,-1}}
local directions={table.unpack(straight)}
for _,offset in ipairs(diagonal) do table.insert(directions,offset) end
local offsets={{1,2},{2,1},{2,-1},{1,-2},{-1,-2},{-2,-1},{-2,1},{-1,2}}
local filesByRank, knightTargets, rays = {}, {}, {}
for rank=1,8 do
 for file=1,8 do
  local square=sq(file,rank)
  table.insert(filesByRank,square)
  local targets={}
  for _,offset in ipairs(offsets) do
   local target=sq(file+offset[1],rank+offset[2])
   if target then table.insert(targets,target) end
  end
  knightTargets[square]=targets
  local lines={}
  for _,offset in ipairs(directions) do
   local line={}
   for distance=1,7 do
    local target=sq(file+distance*offset[1],rank+distance*offset[2])
    if not target then break end
    table.insert(line,target)
   end
   table.insert(lines,line)
  end
  rays[square]=lines
 end
end
local rights={"wK","wQ","bK","bQ"}
local pawnOffsets={-1,1}

function Engine.initial()
 local b={}; for x=1,8 do b[sq(x,2)]="wP"; b[sq(x,7)]="bP" end
 local row={"R","N","B","Q","K","B","N","R"}; for x=1,8 do b[sq(x,1)]="w"..row[x]; b[sq(x,8)]="b"..row[x] end
 local state={board=b,turn="w",castling={wK=true,wQ=true,bK=true,bQ=true},halfmove=0,fullmove=1,history={},positions={}}
 state.positions[Engine.positionKey(state)]=1
 return state
end
local function attacked(board,target,by,source)
 local tx,ty=xy(target)
 local pawnY=ty+(by=="w" and -1 or 1)
 local pawn,knight,queen,king,rook,bishop=by.."P",by.."N",by.."Q",by.."K",by.."R",by.."B"
 local pawnLeft,pawnRight=sq(tx-1,pawnY),sq(tx+1,pawnY)
 if ((not source or source==pawnLeft) and board[pawnLeft]==pawn) or
    ((not source or source==pawnRight) and board[pawnRight]==pawn) then return true end
 for _,square in ipairs(knightTargets[target]) do if (not source or source==square) and board[square]==knight then return true end end
 for direction,line in ipairs(rays[target]) do
  local slider=direction<=4 and rook or bishop
  for distance,square in ipairs(line) do
   local piece=board[square]
   if piece then
    if (not source or source==square) and (piece==slider or piece==queen or (distance==1 and piece==king)) then return true end
    break
   end
  end
 end
 return false
end
function Engine.attacksFrom(state,from)
 local piece=state.board[from]
 local result={}
 if not piece then return result end
 for _,target in ipairs(filesByRank) do
  if target~=from and attacked(state.board,target,string.sub(piece,1,1),from) then
   table.insert(result,target)
  end
 end
 return result
end

local function kingSquare(board,color)
 local encoded=color.."K"
 for square,piece in pairs(board) do if piece==encoded then return square end end
end

function Engine.inCheck(state,color)
 local king=kingSquare(state.board,color)
 return not king or attacked(state.board,king,color=="w" and "b" or "w")
end

local function pseudo(state,from,tacticalOnly)
 local p=state.board[from]; if not p then return {} end
 local color,typ=string.sub(p,1,1),string.sub(p,2,2); local x,y=xy(from); local out={}
 local function add(to,promotion,special)
  if not to then return end
  local target=state.board[to]
  if tacticalOnly and not target and not promotion and special~="enpassant" then return end
  if target and (string.sub(target,1,1)==color or string.sub(target,2,2)=="K") then return end
  if promotion then
   for _,kind in ipairs({"Q","R","B","N"}) do table.insert(out,{from=from,to=to,promotion=kind}) end
  else
   table.insert(out,{from=from,to=to,special=special})
  end
 end
 if typ=="P" then
  local dir=color=="w" and 1 or -1; local ny=y+dir
  if sq(x,ny) and not state.board[sq(x,ny)] then add(sq(x,ny),ny==(color=="w" and 8 or 1) and "Q" or nil); if y==(color=="w" and 2 or 7) and not state.board[sq(x,y+2*dir)] then add(sq(x,y+2*dir),nil,"double") end end
  for _,dx in ipairs(pawnOffsets) do local to=sq(x+dx,ny); if to and state.board[to] and string.sub(state.board[to],1,1)~=color then add(to,ny==(color=="w" and 8 or 1) and "Q" or nil) elseif to and to==state.ep and state.board[sq(x+dx,y)]==(color=="w" and "bP" or "wP") then add(to,nil,"enpassant") end end
 elseif typ=="N" then
  for _,target in ipairs(knightTargets[from]) do add(target) end
 else
  local first=typ=="B" and 5 or 1
  local last=typ=="R" and 4 or 8
  for direction=first,last do
   for _,target in ipairs(rays[from][direction]) do
    add(target)
    if state.board[target] or typ=="K" then break end
   end
  end
  if typ=="K" and not tacticalOnly and not Engine.inCheck(state,color) then local rank=color=="w" and 1 or 8
   for _,side in ipairs({"K","Q"}) do local rookFile=side=="K" and 8 or 1; if x==5 and y==rank and state.castling[color..side] and state.board[sq(rookFile,rank)]==color.."R" then local step=side=="K" and 1 or -1; local clear=true; for fx=x+step,rookFile-step,step do if state.board[sq(fx,rank)] then clear=false end end; local safe=true; for fx=x+step,x+2*step,step do if attacked(state.board,sq(fx,rank),color=="w" and "b" or "w") then safe=false end end; if clear and safe then add(sq(x+2*step,rank),nil,"castle"..side) end end end
  end
 end
 return out
end
local function applyPosition(state,m,record)
 local n=table.clone(state)
 n.proofKey=nil
 n.board=table.clone(state.board)
 n.castling=table.clone(state.castling)
 local p=n.board[m.from]; if not p then return nil end; local color,typ=string.sub(p,1,1),string.sub(p,2,2); local captured=n.board[m.to]
 n.board[m.from]=nil; if m.special=="enpassant" then local tx,ty=xy(m.to); local cs=sq(tx,ty+(color=="w" and -1 or 1)); captured=n.board[cs]; n.board[cs]=nil end
 if m.special=="castleK" or m.special=="castleQ" then local tx,ty=xy(m.to); local rank=ty; local rookFrom=sq(m.special=="castleK" and 8 or 1,rank); local rookTo=sq(m.special=="castleK" and tx-1 or tx+1,rank); n.board[rookTo]=n.board[rookFrom]; n.board[rookFrom]=nil end
 n.board[m.to]=color..(m.promotion or typ); n.ep=nil
 if m.special=="double" then local tx,ty=xy(m.to); n.ep=sq(tx,ty+(color=="w" and -1 or 1)) end
 if typ=="K" then n.castling[color.."K"]=false; n.castling[color.."Q"]=false end
 if m.from=="a1" then n.castling.wQ=false elseif m.from=="h1" then n.castling.wK=false elseif m.from=="a8" then n.castling.bQ=false elseif m.from=="h8" then n.castling.bK=false end
 if m.to=="a1" then n.castling.wQ=false elseif m.to=="h1" then n.castling.wK=false elseif m.to=="a8" then n.castling.bQ=false elseif m.to=="h8" then n.castling.bK=false end
 n.halfmove=(typ=="P" or captured) and 0 or n.halfmove+1; if color=="b" then n.fullmove+=1 end; n.turn=color=="w" and "b" or "w"
 if not record then return n end
 n.lastMove={from=m.from,to=m.to}
 return n,{from=m.from,to=m.to,color=color,promotion=m.promotion,special=m.special,captured=captured}
end
-- Work on one scratch board per move list. Only occupancy matters when
-- checking the king; rights, clocks and history stay on the real position.
local function attackedAfter(board,move,mover,king,attacker)
 local from,to=move.from,move.to
 local piece,target=board[from],board[to]
 local extraFrom,extraTo,extraPiece
 if move.special=="enpassant" then
  local x,y=xy(to)
  extraFrom=sq(x,y+(mover=="w" and -1 or 1))
 elseif move.special=="castleK" or move.special=="castleQ" then
  local x,y=xy(to)
  local kingside=move.special=="castleK"
  extraFrom=sq(kingside and 8 or 1,y)
  extraTo=sq(x+(kingside and -1 or 1),y)
 end
 if extraFrom then
  extraPiece=board[extraFrom]
  board[extraFrom]=nil
  if extraTo then board[extraTo]=extraPiece end
 end
 board[from]=nil
 board[to]=move.promotion and mover..move.promotion or piece
 local threat=attacked(board,from==king and to or king,attacker)
 board[from]=piece
 board[to]=target
 if extraFrom then
  board[extraFrom]=extraPiece
  if extraTo then board[extraTo]=nil end
 end
 return threat
end

local function kingSafeAfter(board,move,color,king)
 return not attackedAfter(board,move,color,king,color=="w" and "b" or "w")
end

-- Reuse occupancy and the opposing king's location across legal candidates.
function Engine.checkingMoveTester(state)
 local mover=state.turn
 local king=kingSquare(state.board,mover=="w" and "b" or "w")
 if not king then return function() return false end end
 local scratch=table.clone(state.board)
 return function(move)
  return attackedAfter(scratch,move,mover,king,mover)
 end
end

function Engine.legalMoves(state,from,color)
 local p=state.board[from]
 color=color or state.turn
 if not p or string.sub(p,1,1)~=color then return {} end
 local king=kingSquare(state.board,color)
 if not king then return {} end
 local scratch=table.clone(state.board)
 local out={}
 for _,move in ipairs(pseudo(state,from)) do
  if kingSafeAfter(scratch,move,color,king) then table.insert(out,move) end
 end
 return out
end
local function legalForColor(state,color,tactical,firstOnly)
 local king=kingSquare(state.board,color)
 if not king then
  if firstOnly then return false end
  return {}
 end
 local scratch=table.clone(state.board)
 local out={}
 for from,piece in pairs(state.board) do
  if string.sub(piece,1,1)==color then
   for _,move in ipairs(pseudo(state,from,tactical==true)) do
    local isTactical=state.board[move.to]~=nil or move.promotion~=nil or move.special=="enpassant"
    if not tactical or (tactical=="quiet" and not isTactical) or (tactical==true and isTactical) then
     if kingSafeAfter(scratch,move,color,king) then
      if firstOnly then return true end
      table.insert(out,move)
     end
    end
   end
  end
 end
 if firstOnly then return false end
 return out
end

function Engine.allLegal(state,color)
 return legalForColor(state,color or state.turn,false,false)
end

function Engine.tacticalMoves(state)
 return legalForColor(state,state.turn,true,false)
end

function Engine.hasQuiet(state)
 return legalForColor(state,state.turn,"quiet",true)
end

function Engine.hasLegal(state)
 return legalForColor(state,state.turn,false,true)
end
-- A repetition includes en passant only when the side to move can legally capture.
function Engine.positionKey(state)
 local parts=table.create(70)
 parts[1]=state.turn
 for index,right in ipairs(rights) do
  parts[index+1]=state.castling[right] and right or "-"
 end
 local ep="-"
 if state.ep then
  local x,y=xy(state.ep)
  local rank=y+(state.turn=="w" and -1 or 1)
  for _,dx in ipairs(pawnOffsets) do
   local from=sq(x+dx,rank)
   if from and state.board[from]==state.turn.."P" then
    for _,move in ipairs(Engine.legalMoves(state,from)) do
     if move.special=="enpassant" then ep=state.ep end
    end
   end
  end
 end
 parts[6]=ep
 for index,square in ipairs(filesByRank) do parts[index+6]=state.board[square] or "-" end
 return table.concat(parts,"/")
end

function Engine.searchApply(state,move)
 local nextState=applyPosition(state,move)
 return nextState
end

function Engine.sanStem(state,move,legal)
   local kind=string.sub(state.board[move.from],2,2)
   if move.special=="castleK" then return "O-O" end
   if move.special=="castleQ" then return "O-O-O" end
   local capture=state.board[move.to]~=nil or move.special=="enpassant"
   local head=kind=="P" and (capture and string.sub(move.from,1,1) or "") or kind
   if kind~="P" then
    local ambiguous,sameFile,sameRank=false,false,false
    local candidates=legal
    if not candidates then
     candidates={}
     for from,piece in pairs(state.board) do
      if from~=move.from and piece==state.board[move.from] then
       for _,other in ipairs(Engine.legalMoves(state,from,state.turn)) do
        if other.to==move.to then table.insert(candidates,other) end
       end
      end
     end
    end
    for _,other in ipairs(candidates) do
     if other.from~=move.from and other.to==move.to and state.board[other.from]==state.board[move.from] then
      ambiguous=true
      if string.sub(other.from,1,1)==string.sub(move.from,1,1) then sameFile=true end
      if string.sub(other.from,2)==string.sub(move.from,2) then sameRank=true end
     end
    end
    if ambiguous then head=head..(not sameFile and string.sub(move.from,1,1) or not sameRank and string.sub(move.from,2) or move.from) end
   end
   return head..(capture and "x" or "")..move.to..(move.promotion and "="..move.promotion or "")
  end

function Engine.apply(state,move,recordHistory)
 local nextState,entry=applyPosition(state,move,recordHistory~=false)
 if not nextState then return nil end
 if recordHistory~=false then
  nextState.history=table.clone(state.history)
  table.insert(nextState.history,entry)
 end
 nextState.positions=table.clone(state.positions)
 local key=Engine.positionKey(nextState)
 if recordHistory==false then nextState.proofKey=key end
 nextState.positions[key]=(nextState.positions[key] or 0)+1
 return nextState
end

-- Only moves presented to players need notation. Engine search uses apply/searchApply.
function Engine.applyRecorded(state,move)
 local after=Engine.apply(state,move)
 if not after then return nil end
 local suffix=""
 if Engine.inCheck(after,after.turn) then
  suffix=Engine.hasLegal(after) and "+" or "#"
 end
 local entry=after.history[#after.history]
 entry.san=Engine.sanStem(state,move)..suffix
 entry.number=state.fullmove
 return after
end

function Engine.insufficientMaterial(state)
 local minors=0
 local bishopColor
 local onlySameColorBishops=true
 for square,piece in pairs(state.board) do
  local kind=string.sub(piece,2,2)
  if kind=="P" or kind=="R" or kind=="Q" then return false end
  if kind=="B" or kind=="N" then minors+=1 end
  if kind=="N" then onlySameColorBishops=false end
  if kind=="B" then
   local file,rank=xy(square)
   local color=(file+rank)%2
   if bishopColor~=nil and color~=bishopColor then onlySameColorBishops=false end
   bishopColor=color
  end
 end
 return minors<=1 or onlySameColorBishops
end

-- A bare king cannot give mate, even with help from the opponent.
-- Do not guess that other material is dead merely because it cannot force mate.
function Engine.hasMatingPiece(state,color)
 for _,piece in pairs(state.board) do
  if string.sub(piece,1,1)==color and string.sub(piece,2,2)~="K" then return true end
 end
 return false
end

function Engine.claimReason(state,move)
 local position=move and applyPosition(state,move) or state
 local repetitions=(state.positions[Engine.positionKey(position)] or 0)+(move and 1 or 0)
 if repetitions>=3 then return "Threefold repetition" end
 if position.halfmove>=100 then return "50-move rule" end
end

local function canTryClaim(state)
 if state.halfmove>=99 then return true end
 for _,count in pairs(state.positions) do
  if count>=2 then return true end
 end
 return false
end

function Engine.mayClaimWithMove(state)
 if not canTryClaim(state) then return false end
 for _,move in ipairs(Engine.allLegal(state,state.turn)) do
  if Engine.claimReason(state,move) then return true end
 end
 return false
end

function Engine.status(state)
 local moves=Engine.allLegal(state,state.turn)
 local checked=Engine.inCheck(state,state.turn)
 if #moves==0 then return checked and "checkmate" or "stalemate" end
 if Engine.insufficientMaterial(state) then return "draw","Insufficient material" end
 if (state.positions[Engine.positionKey(state)] or 0)>=5 then return "draw","Fivefold repetition" end
 if state.halfmove>=150 then return "draw","75-move rule" end
 return checked and "check" or "playing"
end

function Engine.public(state)
 local status,reason=Engine.status(state)
 local active=status=="playing" or status=="check"
 local claim=active and Engine.claimReason(state) or nil
 return {board=state.board,turn=state.turn,lastMove=state.lastMove,history=state.history,
  status=status,drawReason=reason,claimReason=claim,
  mayClaimWithMove=active and not claim and Engine.mayClaimWithMove(state),halfmove=state.halfmove,fullmove=state.fullmove}
end
function Engine.customPosition(setup)
 if type(setup)~="table" or type(setup.board)~="table" or (setup.turn~="w" and setup.turn~="b") then
  return nil,"Choose which color moves first and place both kings."
 end
 local kings={w=0,b=0}
 local board={}
 for square,piece in pairs(setup.board) do
  if type(square)~="string" or not string.match(square,"^[a-h][1-8]$") or
      type(piece)~="string" or not string.match(piece,"^[wb][PNBRQK]$") then
   return nil,"The board contains an invalid square or piece."
  end
  local kind=string.sub(piece,2,2)
  if kind=="K" then
   local color=string.sub(piece,1,1)
   kings[color]+=1
  elseif kind=="P" and (string.sub(square,2,2)=="1" or string.sub(square,2,2)=="8") then
   return nil,"A pawn on the first or eighth rank must already be promoted."
  end
  board[square]=piece
 end
 if kings.w~=1 or kings.b~=1 then return nil,"Place exactly one king of each color." end
 local whiteFile,whiteRank=xy(kingSquare(board,"w"))
 local blackFile,blackRank=xy(kingSquare(board,"b"))
 if math.abs(whiteFile-blackFile)<=1 and math.abs(whiteRank-blackRank)<=1 then
  return nil,"The kings cannot be next to each other."
 end
 local state={board=board,turn=setup.turn,castling={},halfmove=0,fullmove=1,history={},positions={}}
 local waiting=setup.turn=="w" and "b" or "w"
 if Engine.inCheck(state,waiting) then
  return nil,"Only the side to move can start in check. Change the turn or adjust the board."
 end
 state.positions[Engine.positionKey(state)]=1
 return state
end
return Engine
