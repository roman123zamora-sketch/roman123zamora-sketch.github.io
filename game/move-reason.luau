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

-- Compare the same forcing reply after a legal quiet alternative. The threat must
-- disappear because of the recommended move, rather than because White passes.
local function defensiveContrast(engine,state,move,legal,after)
 local opponent=after.turn
 local baseline=hypothetical(state,opponent)
 local baselineMates=mates(engine,baseline,64)
 local unaddressedMates=#baselineMates>0 and #mates(engine,after,1)>0
 local baselineChecks=engine.checkingMoveTester(baseline)
 local baselineCaptures=engine.tacticalMoves(baseline)
 local remaining=engine.allLegal(after)
 local remainingChecks=engine.checkingMoveTester(after)
 local alternatives={}
 for _,other in ipairs(legal) do
  if not same(other,move) and not state.board[other.to] and not other.special then
   table.insert(alternatives,other)
  end
 end
 table.sort(alternatives,function(a,b) return a.from..a.to<b.from..b.to end)
 local entry
 for _,other in ipairs(alternatives) do
  local child=engine.apply(state,other,false)
  local outcome=engine.status(child)
  if outcome=="playing" then
   if #baselineMates>0 and not unaddressedMates then
    for _,mate in ipairs(mates(engine,child,64)) do
     for _,original in ipairs(baselineMates) do
      if same(mate,original) then
       return "mate.stops",{square=mate.to},{alternative=other,threat=mate}
      end
     end
    end
   end
   if not entry then
    local checks=engine.checkingMoveTester(child)
    for _,threat in ipairs(engine.tacticalMoves(child)) do
     if child.board[threat.from]==opponent.."R" and child.board[threat.to]==state.turn.."P"
       and checks(threat) then
      local landed=engine.apply(child,threat,false)
      local canTake=false
      for _,reply in ipairs(engine.tacticalMoves(landed)) do
       if reply.to==threat.to then canTake=true; break end
      end
      local stillChecks=false
      for _,reply in ipairs(remaining) do
       if same(reply,threat) and remainingChecks(reply) then stillChecks=true; break end
      end
      -- A moved blocker actually obstructs the rook's path.
      local file=string.sub(threat.from,1,1)
      local a,b,c=tonumber(string.sub(threat.from,2)),tonumber(string.sub(threat.to,2)),tonumber(string.sub(move.to,2))
      local existed=false
      for _,original in ipairs(baselineCaptures) do
       if same(original,threat) and baselineChecks(original) then existed=true; break end
      end
      if existed and not canTake and not stillChecks and string.sub(threat.to,1,1)==file
        and string.sub(move.to,1,1)==file and c>math.min(a,b) and c<math.max(a,b) then
       entry={{square=threat.to},{alternative=other,threat=threat,blocker=move.to}}
       break
      end
     end
    end
   end
  end
  if entry and (#baselineMates==0 or unaddressedMates) then break end
 end
 if entry then return "king.deniesRookEntry",entry[1],entry[2] end
end

function Reason.describe(engine,puzzles,state,move,legal,after,status,options)
 options=options or {}
 local side=state.turn
 local mover=kind(state.board[move.from])
 local target=kind(state.board[move.to])
 local instruction=moveInstruction(state,move,legal)
 local candidates={}
 local function offer(priority,key,values,evidence)
  table.insert(candidates,{priority=priority,reason=phrase(key,values),evidence=evidence or values})
 end
 local function choose()
  local best
  for _,candidate in ipairs(candidates) do
   if not best or candidate.priority>best.priority then best=candidate end
  end
  local answer={instruction=instruction,reason=best and best.reason}
  if options.debug then
   answer.explanation={selected=best and best.reason.key,candidates=candidates}
  end
  return answer
 end
 local function result(reason,values)
  offer(1000,reason,values)
  return choose()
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
 if checked and engine.inCheck(state,side) then offer(40,"check.counter") end
 local fresh=engine.attacksFrom(after,move.to)
 local previous=engine.attacksFrom(state,move.from)
 if checked then
  local king
  for square,occupant in pairs(after.board) do if occupant==enemy(side).."K" then king=square; break end end
  local checkers=0
  for square,occupant in pairs(after.board) do
   if string.sub(occupant,1,1)==side and has(engine.attacksFrom(after,square),king) then checkers+=1 end
  end
  if checkers>1 then offer(45,"check.double") end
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

 end
 if move.special=="castleK" or move.special=="castleQ" then
  local file=string.byte(move.to,1)
  local pawnRank=side=="w" and "2" or "7"
  local cover=0
  for offset=-1,1 do
   if after.board[string.char(file+offset)..pawnRank]==side.."P" then cover+=1 end
  end
  offer(35,cover>=2 and "castle.shelter" or "castle.rook")
 end

 if options.deep then
  local replies=engine.allLegal(after)
  local inDanger=not checked and (kind(state.board[move.from])=="K" or
    #engine.tacticalMoves(hypothetical(state,enemy(side)))>0 or
    #mates(engine,hypothetical(state,enemy(side)),1)>0)
  if inDanger and #replies>0 then
   local key,values,evidence=defensiveContrast(engine,state,move,legal,after)
   if key then offer(key=="mate.stops" and 90 or 75,key,values,evidence) end
  end
  if not checked then
   local threats=mates(engine,hypothetical(after,side),2)
   if #threats>0 then
    local answerable=false
    for _,reply in ipairs(engine.allLegal(after)) do
     local defended=engine.apply(after,reply,false)
     local defenseStatus=engine.status(defended)
     if defenseStatus=="draw" or defenseStatus=="stalemate" or defenseStatus=="checkmate" or #mates(engine,defended,1)==0 then answerable=true; break end
    end
    if not answerable then return result("mate.forced",{moves=2}) end
    if #threats>1 and threats[1].to~=threats[2].to then offer(80,"mate.twoThreats")
    else offer(79,"mate.threat",{square=threats[1].to}) end
   end
  end
 end

 if options.material and options.material>=100 and puzzles.lessonMaterialLine(engine,options.bot,state,move,options.material,4) then
  offer(85,"capture.verifiedGain",nil,{minimumGain=options.material})
 end
 if target and value[target]>=3 then
  local recoverable=false
  for _,reply in ipairs(engine.tacticalMoves(after)) do
   if reply.to==move.to then recoverable=true; break end
  end
  if not recoverable then offer(65,"capture.freePiece",{piece=names[target]},{square=move.to}) end
 end

 local develops=(mover=="N" or mover=="B") and string.sub(move.from,2)==(side=="w" and "1" or "8") and
   string.sub(move.to,2)~=string.sub(move.from,2)
 local wasInCheck=engine.inCheck(state,side)
 if wasInCheck and mover~="K" and not target and not move.special then
  offer(57,"king.blocksCheck",nil,{blocker=move.to})
 end
 local beforeOpponent=not wasInCheck and hypothetical(state,enemy(side))
 if beforeOpponent and value[mover]>=3 and mover~="K" and not target then
  local threat
  for _,capture in ipairs(engine.tacticalMoves(beforeOpponent)) do
   if capture.to==move.from and value[kind(state.board[capture.from])]<value[mover] then
    threat=capture; break
   end
  end
  if threat then
   local capturable=false
   local pawnRecapture
   local covered=true
   for _,capture in ipairs(engine.tacticalMoves(after)) do
    local attacker=kind(after.board[capture.from])
    if capture.to==move.to and value[attacker]<=value[mover] then
     capturable=true
     local exchange=engine.apply(after,capture,false)
     local reply
     for _,recapture in ipairs(engine.tacticalMoves(exchange)) do
      if recapture.to==move.to and kind(exchange.board[recapture.from])=="P" then
       reply=recapture; break
      end
     end
     if value[attacker]==value[mover] and reply then pawnRecapture=reply
     else covered=false end
    end
   end
   if not capturable then
    offer(62,"piece.escapes",{piece=names[mover]},{threat=threat})
   elseif covered and kind(state.board[threat.from])=="P" then
    offer(63,"piece.evadesPawnWithSupport",nil,{threat=threat,recapture=pawnRecapture})
   end
  end
 end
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
  if qualifies then offer(88,"tactic.kingFork",{piece=names[kind(after.board[prize])]},{target=prize,replies=engine.allLegal(after)}) end
 end
 local primary=targets[1]
 if primary and kind(after.board[primary])=="K" then primary=targets[2] end
 if primary and not has(previous,primary) and pinnedToKing(after,move.to,primary,side) then
  offer(56,"tactic.pin",{piece=names[kind(after.board[primary])]},{pinned=primary})
 end

 -- Lesson cues can prioritize an authored square once the board verifies its
 -- purpose. Merely attacking a previously unattacked empty square is no cue.
 for _,square in ipairs(options.focus or {}) do
  if has(defenses,square) then
   offer(51,develops and "develop.defend" or "piece.defend",{square=square,piece=names[kind(after.board[square])]})
  end
 end
 -- Pressure matters when a second piece joins the attack on a pawn
 -- beside the king or when the move directly challenges central occupation.
 if primary and not has(previous,primary) and not checked then
  local victim=kind(after.board[primary])
  if victim=="P" then
   local kingFile
   for square,occupant in pairs(after.board) do
    if occupant==enemy(side).."K" then kingFile=string.byte(square,1); break end
   end
   if kingFile and math.abs(kingFile-string.byte(primary,1))<=1 then
    for square,occupant in pairs(after.board) do
     if square~=move.to and string.sub(occupant,1,1)==side and has(engine.attacksFrom(after,square),primary) then
      offer(48,"king.pressuresCover",{square=primary},{otherAttacker=square}); break
     end
    end
   end
   if mover=="P" and has(center,primary) then offer(47,"pawn.challengesCenter",{square=primary}) end
  end
 end
 if mover=="R" then
  local file=string.sub(move.to,1,1)
  if file~=string.sub(move.from,1,1) then
   local open=true
   for square,occupant in pairs(after.board) do
    if string.sub(square,1,1)==file and kind(occupant)=="P" then open=false; break end
   end
   if open then offer(42,"rook.openFile",{file=file}) end
  end
 end
 for _,square in ipairs(center) do
  if move.to==square and mover=="P" then offer(36,"pawn.center") end
  if mover=="P" and not has(previous,square) and has(fresh,square) and after.board[square]==side.."P" then
   offer(44,"pawn.supportsCenter",{square=square})
  end
  if develops and has(fresh,square) and not has(previous,square) then
   offer(27,"develop.control",{square=square})
  end
 end
 table.sort(defenses)
 for _,square in ipairs(defenses) do
  if develops and has(center,square) then offer(43,"develop.defend",{square=square}) end
 end
 if checked then
  local replies=engine.allLegal(after)
  if #replies==1 then
   local reply=replies[1]
   if kind(after.board[reply.from])=="K" and reply.to~=move.to then
    offer(52,"check.drivesKing",{square=reply.to},{reply=reply})
   elseif reply.to==move.to and target==nil and mover~="K" then
    offer(32,"check.forcesCapture",{piece=names[kind(after.board[reply.from])],square=reply.to},{reply=reply})
   elseif not after.board[reply.to] then
    offer(32,"check.forcesBlock",{square=reply.to},{reply=reply})
   end
  end
 end
 if #legal==1 and engine.inCheck(state,side) then offer(46,"check.onlyEscape") end
 if mover=="P" and not move.promotion then
  local bishops={}
  for square,occupant in pairs(state.board) do
   if occupant==side.."B" then table.insert(bishops,square) end
  end
  table.sort(bishops)
  for _,square in ipairs(bishops) do
   if has(engine.attacksFrom(state,square),move.from) then
    for _,opened in ipairs(engine.attacksFrom(after,square)) do
     if not has(engine.attacksFrom(state,square),opened) then offer(33,"pawn.opensBishop",nil,{bishop=square,opened=opened}); break end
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
  if passed then offer(49,"pawn.passed",{file=string.sub(move.to,1,1)}) end
 end
 -- A plain check, king escape or promotion is already apparent on the board.
 -- Keep only consequences that add something to the move instruction.
 if move.promotion and checked then offer(25,"promotion.check") end
 if target and value[target]==value[mover] then
  for _,reply in ipairs(engine.tacticalMoves(after)) do
   if reply.to==move.to then offer(22,"capture.offersTrade",{piece=names[target],ownPiece=names[mover]}); break end
  end
 end
 if move.special=="enpassant" then
  local file=string.sub(move.from,1,1)
  local open=true
  for square,piece in pairs(after.board) do
   if string.sub(square,1,1)==file and kind(piece)=="P" then open=false; break end
  end
  if open then offer(30,"capture.opensFile",{file=file}) end
 end
 if (mover=="P" or mover=="N" or mover=="B" or mover=="Q") and not checked then
  local sliders={}
  for square,occupant in pairs(after.board) do
   if occupant==side.."R" or occupant==side.."B" then table.insert(sliders,square) end
  end
  table.sort(sliders)
  for _,square in ipairs(sliders) do
   if square~=move.to and has(engine.attacksFrom(state,square),move.from) then
    local original=engine.attacksFrom(state,square)
    for _,opened in ipairs(engine.attacksFrom(after,square)) do
     local piece=after.board[opened]
     if not has(original,opened) then
      if piece==side.."R" and after.board[square]==side.."R" then
       offer(37,"rook.connects")
      elseif piece and string.sub(piece,1,1)~=side and kind(piece)~="K" then
       offer(39,"piece.opensAttack",{piece=names[kind(piece)],square=opened},{attacker=square})
      end
     end
    end
   end
  end
 end
 for _,square in ipairs(defenses) do
  captures=captures or engine.tacticalMoves(after)
  for _,capture in ipairs(captures) do
   if capture.to==square and value[kind(after.board[capture.from])]<=value[kind(after.board[square])] then
    offer(29,"piece.guardThreatened",{piece=names[kind(after.board[square])],square=square})
    break
   end
  end
 end
 if primary and not has(previous,primary) and value[kind(after.board[primary])]>value[mover] then
  local safe=true
  for _,reply in ipairs(engine.tacticalMoves(after)) do
   if reply.to==move.to then safe=false; break end
  end
  if safe then offer(28,"piece.pressuresValuable",{piece=names[kind(after.board[primary])],square=primary}) end
 end
 if develops then offer(15,"develop.entersPlay",{piece=names[mover]}) end
 if #candidates==0 and (mover=="B" or mover=="N" or mover=="R" or mover=="Q") then
  local beforeMoves=#engine.legalMoves(state,move.from)
  local ownTurn=hypothetical(after,side)
  if not checked and #engine.legalMoves(ownTurn,move.to)>=beforeMoves+2 then
   offer(10,"piece.moreRoom",{piece=names[mover]})
  end
 end
 return choose()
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
 local function fromDisplayedPosition()
  if not options.state then return nil end
  local fallback=table.clone(options)
  fallback.history=nil
  fallback.origin=nil
  -- The original material target cannot be reconstructed from this frame.
  fallback.material=nil
  return Reason.resolve(engine,puzzles,fallback,bot)
 end
 if options.history or options.origin then
  state=options.origin or engine.initial()
  if options.origin then
   state.castling=state.castling or {}
   state.positions={[engine.positionKey(state)]=1}
   state.history={}
  end
  local initial
  for index,line in ipairs({options.origin and {} or options.history,options.prefix or {}}) do
   for _,intent in ipairs(line) do
    local chosen
    for _,move in ipairs(engine.legalMoves(state,intent.from)) do if same(move,intent) then chosen=move; break end end
    if not chosen then return fromDisplayedPosition() end
    state=engine.apply(state,chosen,false)
   end
   if index==1 then initial=balance(state,state.turn) end
  end
  local displayed=options.state
  if displayed then
   if state.turn~=displayed.turn then return fromDisplayedPosition() end
   for square,piece in pairs(state.board) do
    if displayed.board[square]~=piece then return fromDisplayedPosition() end
   end
   for square,piece in pairs(displayed.board) do
    if state.board[square]~=piece then return fromDisplayedPosition() end
   end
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
  state.positions=analysis and analysis.positions or state.positions or {}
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
