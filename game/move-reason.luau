-- Describe only consequences supported by the legal position or an exact proof.
local Reason={}
local names={P="pawn",N="knight",B="bishop",R="rook",Q="queen",K="king"}
local value={P=1,N=3,B=3,R=5,Q=9,K=100}
local center={"d4","e4","d5","e5"}
local function kind(piece) return piece and string.sub(piece,2) end
local function enemy(side) return side=="w" and "b" or "w" end
local function has(list,item) return table.find(list,item)~=nil end
local function phrase(key,values) return {key=key,values=values or {}} end
local function same(a,b) return a.from==b.from and a.to==b.to and a.promotion==b.promotion end

local function mates(engine,state,limit)
 local found={}
 local checks=engine.checkingMoveTester(state)
 for _,move in ipairs(engine.allLegal(state)) do
  if checks(move) and engine.status(engine.apply(state,move,false))=="checkmate" then
   table.insert(found,move)
   if #found>=limit then break end
  end
 end
 return found
end

local function hypothetical(state,side)
 local copy=table.clone(state)
 copy.turn=side
 copy.ep=nil
 return copy
end

local function pinnedToKing(state,from,to,side)
 local piece=kind(state.board[from])
 local dx=string.byte(to,1)-string.byte(from,1)
 local dy=tonumber(string.sub(to,2))-tonumber(string.sub(from,2))
 local straight=dx==0 or dy==0
 if not ((straight and (piece=="R" or piece=="Q")) or
     (math.abs(dx)==math.abs(dy) and (piece=="B" or piece=="Q"))) then return false end
 local x,y=string.byte(to,1),tonumber(string.sub(to,2))
 dx,dy=math.sign(dx),math.sign(dy)
 for i=1,7 do
  x+=dx; y+=dy
  if x<97 or x>104 or y<1 or y>8 then return false end
  local other=state.board[string.char(x)..y]
  if other then return other==enemy(side).."K" end
 end
 return false
end

local function moveInstruction(state,move,legal)
 local mover=kind(state.board[move.from])
 local target=kind(state.board[move.to])
 local piece=names[mover]
 local fields={piece=piece,square=move.to,source=move.from,promotion=names[move.promotion]}
 local instruction="move.normal"
 if move.special=="castleK" then instruction="move.castleKingside"
 elseif move.special=="castleQ" then instruction="move.castleQueenside"
 elseif move.special=="enpassant" then instruction="move.enPassant"
 elseif move.promotion then instruction=target and "move.capturePromotion" or "move.promotion"
 else
  local ambiguous=false
  for _,other in ipairs(legal) do
   if other.from~=move.from and other.to==move.to and state.board[other.from]==state.board[move.from] then ambiguous=true; break end
  end
  if ambiguous then instruction=target and "move.captureDistinct" or "move.distinct"
  elseif target then instruction="move.capture" end
 end
 return phrase(instruction,fields)
end

function Reason.describe(engine,puzzles,state,move,legal,after,status,options)
 options=options or {}
 local side=state.turn
 local mover=kind(state.board[move.from])
 local target=kind(state.board[move.to])
 local piece=names[mover]
 local instruction=moveInstruction(state,move,legal)
 local function result(reason,values)
  return {instruction=instruction,reason=phrase(reason,values)}
 end

 if status=="checkmate" then return result("mate.immediate") end
 if status=="stalemate" or status=="draw" then
  if options.deep and #legal>1 then
   local only=true
   for _,alternative in ipairs(legal) do
    if not same(alternative,move) then
     local child=engine.apply(state,alternative,false)
     local outcome=engine.status(child)
     if (outcome~="playing" and outcome~="check") or #mates(engine,child,1)==0 then only=false; break end
    end
   end
   if only then return result("draw.only") end
  end
  return result(status=="stalemate" and "draw.stalemate" or "draw.immediate")
 end

 -- A candidate mate distance is only a hint to the proof search.
 if options.mate and options.mate>=2 then
  for n=2,math.min(4,options.mate) do
   if puzzles.lessonMateReply(engine,after,n-1,false,true) then
    return result("mate.forced",{moves=n})
   end
  end
 end

 local checked=status=="check"
 if checked and engine.inCheck(state,side) then return result("check.counter") end
 local fresh=engine.attacksFrom(after,move.to)
 local previous=engine.attacksFrom(state,move.from)
 if checked then
  local king
  for square,occupant in pairs(after.board) do if occupant==enemy(side).."K" then king=square; break end end
  local checkers=0
  for square,occupant in pairs(after.board) do
   if string.sub(occupant,1,1)==side and has(engine.attacksFrom(after,square),king) then checkers+=1 end
  end
  if checkers>1 then return result("check.double") end
 end
 if move.promotion then
  if move.promotion~="Q" then
   for _,other in ipairs(legal) do
    if other.from==move.from and other.to==move.to and other.promotion=="Q" and
       engine.status(engine.apply(state,other,false))=="stalemate" then
     return result("promotion.avoidsStalemate",{piece=names[move.promotion]})
    end
   end
  end
  if checked then return result("promotion.check") end
  return result("promotion.piece",{piece=names[move.promotion]})
 end
 if move.special=="castleK" or move.special=="castleQ" then
  return result(checked and "castle.check" or "castle.rook")
 end

 if options.deep then
  local formerThreats=not engine.inCheck(state,enemy(side)) and mates(engine,hypothetical(state,enemy(side)),2) or {}
  if #formerThreats==1 and #mates(engine,after,1)==0 then
   return result("mate.stops",{square=formerThreats[1].to})
  end
  if not checked then
   local threats=mates(engine,hypothetical(after,side),2)
   if #threats>0 then
    local answerable=false
    for _,reply in ipairs(engine.allLegal(after)) do
     local defended=engine.apply(after,reply,false)
     local status=engine.status(defended)
     if status=="draw" or status=="stalemate" or status=="checkmate" or #mates(engine,defended,1)==0 then answerable=true; break end
    end
    if not answerable then return result("mate.forced",{moves=2}) end
    if #threats>1 then return result("mate.twoThreats") end
    return result("mate.threat",{square=threats[1].to})
   end
  end
 end

 if options.material and options.material>=100 and puzzles.lessonMaterialLine(engine,options.bot,state,move,options.material,4) then
  return result("capture.verifiedGain")
 end
 if target then
  return result(checked and "capture.check" or "capture.piece",{piece=names[target]})
 end
 if move.special=="enpassant" then return result("capture.enPassant") end

 local develops=(mover=="N" or mover=="B") and string.sub(move.from,2)==(side=="w" and "1" or "8") and
   string.sub(move.to,2)~=string.sub(move.from,2)
 local targets={}
 local defenses={}
 local captures
 local function canDefend(square)
  captures=captures or engine.tacticalMoves(after)
  for _,capture in ipairs(captures) do
   if capture.to==square then
    local captured=engine.apply(after,capture,false)
    local recaptures=false
    for _,reply in ipairs(engine.legalMoves(captured,move.to)) do
     if reply.to==square then recaptures=true; break end
    end
    if not recaptures then return false end
   end
  end
  return true
 end
 for _,square in ipairs(fresh) do
  local occupant=after.board[square]
  if occupant and string.sub(occupant,1,1)~=side then
   table.insert(targets,square)
  elseif occupant and square~=move.from and not has(previous,square) and canDefend(square) then
   table.insert(defenses,square)
  end
 end
 table.sort(targets,function(a,b)
  local av,bv=value[kind(after.board[a])],value[kind(after.board[b])]
  return av>bv or (av==bv and a<b)
 end)
 if options.deep and checked and kind(after.board[targets[1]])=="K" and targets[2] then
  local prize=targets[2]
  local qualifies=value[kind(after.board[prize])]>value[mover]
  for _,reply in ipairs(engine.allLegal(after)) do
   if not qualifies then break end
   local defended=engine.apply(after,reply,false)
   local safe=false
   if defended.board[move.to]==after.board[move.to] and defended.board[prize]==after.board[prize] then
    for _,capture in ipairs(engine.legalMoves(defended,move.to)) do
     if capture.to==prize then
      local won=engine.apply(defended,capture,false)
      safe=true
      for _,recapture in ipairs(engine.tacticalMoves(won)) do
       if recapture.to==prize then safe=false; break end
      end
      if safe then break end
     end
    end
   end
   qualifies=safe
  end
  if qualifies then return result("tactic.kingFork",{piece=names[kind(after.board[prize])]}) end
 end
 local primary=targets[1]
 if primary and kind(after.board[primary])=="K" then primary=targets[2] end
 if primary and not has(previous,primary) and pinnedToKing(after,move.to,primary,side) then
  return result("tactic.pin",{piece=names[kind(after.board[primary])]})
 end
 if checked then
  if primary and not has(previous,primary) then
   return result("check.attack",{piece=names[kind(after.board[primary])]})
  end
  return result("check.ordinary")
 end
 if develops and primary and not has(previous,primary) then
  return result("develop.attack",{piece=names[kind(after.board[primary])]})
 end

 -- Authored square names may guide the priority, but every claim is checked.
 for _,square in ipairs(options.focus or {}) do
  if has(defenses,square) then
   return result(develops and "develop.defend" or "piece.defend",{square=square})
  end
  if has(fresh,square) and not has(previous,square) and not after.board[square] then
   return result(develops and "develop.control" or "piece.control",{square=square})
  end
 end
 if primary and not has(previous,primary) then
  return result("piece.attack",{piece=names[kind(after.board[primary])],square=primary})
 end
 for _,square in ipairs(center) do
  if move.to==square and mover=="P" then return result("pawn.center") end
  if has(fresh,square) and not has(previous,square) then
   return result(develops and "develop.control" or "piece.control",{square=square})
  end
 end
 table.sort(defenses)
 if defenses[1] then return result(develops and "develop.defend" or "piece.defend",{square=defenses[1]}) end
 if develops then return result("develop.piece",{piece=piece}) end
 if #legal==1 then return result("move.onlyLegal") end
 if mover=="P" then
  for square,occupant in pairs(state.board) do
   if occupant==side.."B" and has(engine.attacksFrom(state,square),move.from) then
    for _,opened in ipairs(engine.attacksFrom(after,square)) do
     if not has(engine.attacksFrom(state,square),opened) then return result("pawn.opensBishop") end
    end
   end
  end
  local file=string.byte(move.to,1)
  local rank=tonumber(string.sub(move.to,2))
  local passed=true
  for square,occupant in pairs(after.board) do
   if occupant==enemy(side).."P" and math.abs(string.byte(square,1)-file)<=1 and
      (tonumber(string.sub(square,2))-rank)*(side=="w" and 1 or -1)>0 then
    passed=false; break
   end
  end
  if passed then return result("pawn.passed",{file=string.sub(move.to,1,1)}) end
  for _,square in ipairs(fresh) do
   if not has(previous,square) then return result("piece.control",{square=square}) end
  end
 end
 if not options.recommended then
  for _,square in ipairs(fresh) do
   if not has(previous,square) then return result("piece.control",{square=square}) end
  end
 end
 return result(options.recommended and "fallback.engine" or "fallback.line")
end

function Reason.resolve(engine,puzzles,options,bot)
 local state
 options.bot=bot
 local function balance(position,side)
  local score=0
  for _,piece in pairs(position.board) do
   local points=({P=100,N=320,B=330,R=500,Q=900,K=0})[kind(piece)]
   score+=string.sub(piece,1,1)==side and points or -points
  end
  return score
 end
 if options.history then
  state=engine.initial()
  local initial
  for index,line in ipairs({options.history,options.prefix or {}}) do
   for _,intent in ipairs(line) do
    local chosen
    for _,move in ipairs(engine.legalMoves(state,intent.from)) do if same(move,intent) then chosen=move; break end end
    if not chosen then return nil end
    state=engine.apply(state,chosen,false)
   end
   if index==1 then initial=balance(state,state.turn) end
  end
  if options.material then options.material-=balance(state,state.turn)-initial end
 else
  state=options.state
  local analysis=state and state.analysis
  if not state or not state.board or not state.turn then return nil end
  state.castling=analysis and analysis.castling or state.castling or {}
  if analysis then state.ep=analysis.ep end
  state.halfmove=state.halfmove or 0
  state.fullmove=state.fullmove or 1
  state.positions=analysis and analysis.positions or {}
 end
 local legal=engine.allLegal(state)
 for _,move in ipairs(legal) do
  if same(move,options.move) then
   if options.instructionOnly then return {instruction=moveInstruction(state,move,legal)} end
   local after=engine.apply(state,move,false)
   return Reason.describe(engine,puzzles,state,move,legal,after,engine.status(after),options)
  end
 end
end

return Reason
