-- Browser and web server implementations of the Roblox services GameService uses.
local now = 0
local pending = {}
local outgoing = {}
local users = {}
local profiles = {}
local services = {}
local serial = 0

local function signal()
 local event = {}
 function event:Connect(handler) self.handler = handler end
 return event
end

local action = {OnServerEvent = signal()}
local update = {}
function update:FireClient(player, kind, data)
 table.insert(outgoing, {user = player.UserId, kind = kind, data = data})
end

local players = {PlayerAdded = signal(), PlayerRemoving = signal()}
function players:GetPlayerByUserId(id) return users[id] end

local root = {Modules = modules}
root.Action = action
root.Update = update
-- Remotes are addressed through two levels in the Roblox model.
local remotes = {}
function remotes:WaitForChild(name) return root[name] end
function root:WaitForChild() return remotes end

services.Players = players
services.ReplicatedStorage = {WaitForChild = function() return root end}
services.HttpService = {GenerateGUID = function()
 serial += 1
 return tostring(serial)
end}
services.DataStoreService = {GetDataStore = function()
 return {
  GetAsync = function(_, id) return profiles[id] end,
  SetAsync = function(_, id, profile)
   profiles[id] = profile
   table.insert(outgoing, {user = tonumber(id), kind = "save", data = profile})
  end
 }
end}

local game = {GetService = function(_, name) return services[name] end}
local workspace = {GetServerTimeNow = function() return now end}
local function require(module) return module end
local nativeTypeof = typeof
local function typeof(value)
 if type(value) == "table" and value.Parent == players then return "Instance" end
 return nativeTypeof(value)
end

local function resume(thread, ...)
 local ok, wait = coroutine.resume(thread, ...)
 if not ok then error(wait) end
 if coroutine.status(thread) ~= "dead" then
  table.insert(pending, {thread = thread, due = now + wait})
 end
end

local task = {
 cooperativeSearch = cooperativeSearch,
 spawn = function(handler, ...) resume(coroutine.create(handler), ...) end,
 wait = function(seconds) coroutine.yield(seconds) end
}

local function tick(time)
 now = time
 local waiting = pending
 pending = {}
 for _, item in ipairs(waiting) do
  if item.due <= now then resume(item.thread)
  else table.insert(pending, item) end
 end
end

-- GAME_SERVICE

local function cssColor(color)
 return string.format("#%02x%02x%02x", math.round(color.R*255), math.round(color.G*255), math.round(color.B*255))
end

local boardCatalog={}
for _,theme in ipairs(modules.ThemeLibrary.themes) do
 local entry={id=theme.id,name=theme.name,edition=theme.edition}
 for _,key in ipairs({"light","dark","frame","stroke"}) do
  entry[key]=cssColor(theme.board[key])
 end
 if theme.ui then
  entry.ui={}
  for key,color in pairs(theme.ui) do entry.ui[key]=cssColor(color) end
 end
 table.insert(boardCatalog,entry)
end

return function(op, time, id, first, second)
 if op == "catalog" then return boardCatalog end
 if op == "puzzle" then return modules.PuzzleSearch.generate(modules.ChessEngine,modules.BotEngine,first) end
 if op == "analysis" or op == "analysisDeep" then return modules.BotEngine.analyze(modules.ChessEngine,first,op=="analysisDeep") end
 if op=="trickyMove" or op=="reviewMove" or op=="practiceMove" or op=="practicePosition" or op=="practiceKey" or op=="workbenchMove" or op=="basicLessonMove" then
  local engine=modules.ChessEngine
  local state=first.state
  local analysis=state.analysis
  state.castling=analysis.castling; state.ep=analysis.ep; state.positions=analysis.positions; state.history={}
  if op=="practiceKey" then
   local position=engine.positionKey(state)
   local repeats={}
   for key,count in pairs(state.positions or {}) do
    if count>1 then table.insert(repeats,key.."="..count) end
   end
   table.sort(repeats)
   return {position,first.skill,state.halfmove>=90 and state.halfmove or 0,table.concat(repeats,";")}
  end
  local status=engine.status(state)
  local active=status=="playing" or status=="check"
  local legal=active and engine.allLegal(state) or {}
  if op=="practicePosition" then return legal end
  if not active then return nil end
  if op=="trickyMove" then return modules.BotEngine.trickyMove(engine,state,first.move,first.best) end
  if op=="reviewMove" then return modules.BotEngine.reviewMove(engine,state,first.move,first.deep,first.classification,false,first.practice,first.live,first.refine) end
  for _,move in ipairs(legal) do
   if move.from==first.move.from and move.to==first.move.to and move.promotion==first.move.promotion then
    local lesson=op=="basicLessonMove"
    local after=(op=="workbenchMove" or lesson) and engine.applyRecorded(state,move) or engine.apply(state,move)
    if op=="workbenchMove" or lesson then
     local function frame(position)
      local view=engine.public(position)
      view.history=nil
      view.openingKey=engine.positionKey(position)
      view.analysis={castling=position.castling,ep=position.ep,positions=position.positions}
      return {state=view,legal=(view.status=="playing" or view.status=="check") and engine.allLegal(position) or {}}
     end
     local entry=after.history[#after.history]
     local result=frame(after)
     result.move=entry
     result.san=entry.san
     if not lesson then return result end
     local values={P=1,N=3,B=3,R=5,Q=9}
     local function value(piece) return piece and values[string.sub(piece,2,2)] or 0 end
     local reply,replyLoss
     if first.combat or first.trade or first.safeCapture then
      for _,candidate in ipairs(result.legal) do
       local victim=after.board[candidate.to]
       if victim and (first.combat or candidate.to==move.to) then
        local replied=engine.applyRecorded(after,candidate)
        local recapture=false
        for _,answer in ipairs(engine.allLegal(replied)) do
         if answer.to==candidate.to then recapture=true; break end
        end
        local loss=value(victim)-(recapture and value(after.board[candidate.from]) or 0)
        if loss>0 and (not replyLoss or loss>replyLoss) then reply,replyLoss=replied,loss end
       end
      end
     end
     if first.materialGain then
      result.materialLine,result.materialVerdict=modules.PuzzleSearch.lessonMaterialLine(engine,modules.BotEngine,state,move,first.materialGain,first.moveLimit)
     end
     if first.defend then
      local from=first.defender or move.to
      if after.board[from] and string.sub(after.board[from],1,1)==state.turn and after.board[first.defend]
          and string.sub(after.board[first.defend],1,1)==state.turn then
       result.defended=table.find(engine.attacksFrom(after,from),first.defend)~=nil
       if result.defended then
        for _,capture in ipairs(result.legal) do
         if capture.to==first.defend then
          local replied=engine.searchApply(after,capture)
          local canTakeBack=false
          for _,response in ipairs(engine.legalMoves(replied,from,replied.turn)) do
           if response.to==first.defend then canTakeBack=true; break end
          end
          if not canTakeBack then result.defended=false; break end
         end
        end
       end
      end
     end
     if first.mate then
      local line,verdict=modules.PuzzleSearch.lessonMateReply(engine,after,first.mate-1,false,first.bounded)
      result.mateVerdict=verdict
      result.forcesMate=line~=nil
      if line and line[1] then reply=engine.applyRecorded(after,line[1]) end
     end
     if first.follow and #result.legal>0 then
      local verified=true
      for _,defense in ipairs(result.legal) do
       local defended=engine.applyRecorded(after,defense)
       local capture
       if defended.board[first.follow.to] and string.sub(defended.board[first.follow.to],1,1)~=state.turn then
        for _,answer in ipairs(engine.legalMoves(defended,first.follow.from,defended.turn)) do
         if answer.to==first.follow.to then capture=answer; break end
        end
       end
       if not capture then verified=false; break end
       local captured=engine.searchApply(defended,capture)
       for _,recapture in ipairs(engine.allLegal(captured)) do
        if recapture.to==first.follow.to then verified=false; break end
       end
       if not verified then break end
      end
      result.verifiedFollow=verified
      if verified then
       local response=modules.BotEngine.reviewHint(engine,after) or result.legal[1]
       reply=engine.applyRecorded(after,response)
      end
     end
     if first.playout and #result.legal>0 then
      local response=modules.BotEngine.reviewHint(engine,after) or result.legal[1]
      reply=engine.applyRecorded(after,response)
     end
     result.gain=value(entry.captured)-(replyLoss or 0)
     if reply then result.reply=frame(reply); result.reply.move=reply.history[#reply.history] end
     if first.idle and not reply and result.state.status=="playing" then
      local waiting=table.clone(after)
      waiting.turn=state.turn
      waiting.ep=nil
      waiting.positions={}
      waiting.positions[engine.positionKey(waiting)]=1
      result.continue=frame(waiting)
     end
     return result
    end
    local report
    if first.skill~="mate" and not first.demonstrate then report=modules.BotEngine.reviewMove(engine,state,move,true,first.skill=="review",first.skill=="tactics",first.practice) end
    local replyState,followState
    local reply=first.reply or report and (report.mateReply or (report.materialError and report.materialError.reply) or report.reply)
    if reply then
     for _,response in ipairs(engine.allLegal(after)) do
      if response.from==reply.from and response.to==reply.to and response.promotion==reply.promotion then
       local replied=engine.apply(after,response)
       replyState=engine.public(replied)
       local nextMove=first.follow or report and report.playedTacticFollow
       if nextMove and (replyState.status=="playing" or replyState.status=="check") then
        for _,follow in ipairs(engine.allLegal(replied)) do
         if follow.from==nextMove.from and follow.to==nextMove.to and follow.promotion==nextMove.promotion then
          followState=engine.public(engine.apply(replied,follow))
          break
         end
        end
       end
       break
      end
     end
    end
    return {state=engine.public(after),report=report,replyState=replyState,followState=followState}
   end
  end
  return nil
 end
 if op == "moveReason" then return modules.MoveReason.resolve(modules.ChessEngine,modules.PuzzleSearch,first,modules.BotEngine) end
 if op == "bestMove" then
  local state=first.state
  local engine=modules.ChessEngine
  if state.analysis then
   state.castling=state.analysis.castling
   state.ep=state.analysis.ep
   state.positions=state.analysis.positions
  end
  local status=engine.status(state)
  local move=(status=="playing" or status=="check") and modules.BotEngine.reviewHint(engine,state) or nil
  if move then
   state.history=state.history or {}
   local after=engine.applyRecorded(state,move)
   move=after.history[#after.history]
  end
  return {move=move}
 end
 if op=="botPreview" then
  local engine=modules.ChessEngine
  local state=first.state
  if state.analysis then
   state.castling=state.analysis.castling
   state.ep=state.analysis.ep
   state.positions=state.analysis.positions
  end
  state.history=state.history or {}
  local seed=first.seed or 1
  local function random()
   seed=(1664525*seed+1013904223)%4294967296
   return seed/4294967296
  end
  local move,details=modules.BotEngine.teacherMove(engine,state,first.rating,
   first.useBook==false and {} or modules.OpeningBook,{random=random,nodes=first.nodes,verifiedBook=first.useBook~=false and modules.TeacherBook or nil})
  return {move=move,details=details}
 end
 if op=="lessonMateProof" or op=="lessonEndgameProof" then
  local engine=modules.ChessEngine
  local state={board=first.board,turn=first.turn or "w",castling=first.castling or {},ep=first.ep,
   halfmove=first.halfmove or 0,fullmove=first.fullmove or 1,history={},positions={}}
  if engine.inCheck(state,state.turn=="w" and "b" or "w") then return nil end
  state.positions[engine.positionKey(state)]=1
  if op=="lessonEndgameProof" then
   local depth=math.clamp(tonumber(first.depth) or 1,1,5)
   local line=modules.PuzzleSearch.lessonEndgameProof(engine,state,state.turn,first.goal,depth)
   if line then return {line=line} end
   return nil
  end
  local bound=math.clamp(tonumber(first.mate) or 1,1,3)
  for moves=1,bound do
   local line=modules.PuzzleSearch.lessonMateReply(engine,state,moves,true)
   if line then return {line=line,mate=moves} end
  end
  return nil
 end
 if op == "courseLesson" then
  local engine=modules.ChessEngine
  local state=engine.initial()
  if first.board then
   state={board=first.board,turn=first.turn or "w",castling=first.castling or {},
    ep=first.ep,halfmove=first.halfmove or 0,fullmove=first.fullmove or 1,history={},positions={}}
   state.positions[engine.positionKey(state)]=1
   if next(state.board) and engine.inCheck(state,state.turn=="w" and "b" or "w") then
    error("The side waiting to move is in check in this lesson position.")
   end
  end
  local function describe(move)
   local view=engine.public(state)
   local legal=engine.allLegal(state)
   if view.status=="draw" then legal={} end
   local attacks={}
   for _,square in ipairs(first.attackFrom or {}) do
    attacks[square]=engine.attacksFrom(state,square)
   end
   local checked={}
   if engine.inCheck(state,state.turn) then table.insert(checked,state.turn) end
   local frame={state=view,legal=legal,attacks=attacks,checked=checked,move=move}
   if first.workbench then
    view.openingKey=engine.positionKey(state)
    view.analysis={castling=state.castling,ep=state.ep,positions=state.positions}
    view.history=nil
   end
   if first.opening then
    frame.key=engine.positionKey(state)
    if move then attacks[move.to]=engine.attacksFrom(state,move.to) end
   end
   return frame
  end
  local frames={describe()}
  for index,intent in ipairs(first.line or {}) do
   local chosen
   local legal=frames[#frames].legal
   for _,move in ipairs(legal) do
    if type(intent)=="string" then
     local token=engine.sanStem(state,move,legal)
     if token==string.gsub(intent,"[+#]$","") then chosen=move; break end
    elseif move.from==intent.from and move.to==intent.to and move.promotion==intent.promotion then
     chosen=move
     break
    end
   end
   if not chosen then error("Invalid course move: "..(type(intent)=="string" and intent or intent.from.."-"..intent.to)) end
   local previous=state
   state=engine.applyRecorded(state,chosen)
   local frame=describe(chosen)
   if first.guidance then
    frame.dialogue=modules.MoveReason.describe(engine,modules.PuzzleSearch,previous,chosen,legal,state,frame.state.status,
      {focus=first.guidance[index]})
   end
   if first.opening then
    frame.san=state.history[#state.history].san
    if type(intent)=="string" and frame.san~=intent and not (first.workbench and string.gsub(frame.san,"[+#]$","")==intent) then error("Expected "..intent.." but the engine found "..frame.san) end
   end
   table.insert(frames,frame)
  end
  local promotions={}
  if first.promotion then
   local original=state
   for _,move in ipairs(frames[#frames].legal) do
    if move.from==first.promotion.from and move.to==first.promotion.to and move.promotion then
     state=engine.applyRecorded(original,move)
     promotions[move.promotion]=describe(move)
    end
   end
  end
  local alternatives={}
  if first.explore then
   local original=state
   for _,move in ipairs(frames[#frames].legal) do
    if move.from==first.explore.from and not move.promotion then
     state=engine.applyRecorded(original,move)
     local result=describe(move)
     local reply
     if first.explore.goal=="safe" then
      for _,candidate in ipairs(result.legal) do
       if candidate.to==move.to then reply=candidate; break end
      end
     end
     local success=not reply and (first.explore.goal~="mate" or result.state.status=="checkmate")
     alternatives[move.to]={frame=result,success=success,reply=reply}
    end
   end
  end
  return {frames=frames,promotions=promotions,alternatives=alternatives}
 end
 -- Invalidate a bot turn before resuming due search coroutines.
 if op=="action" and (first=="reset" or first=="undo" or first=="leave" or first=="resign") then
  now=time
 else
  tick(time)
 end
 if op == "join" then
  local player = {UserId = id, Name = "WebPlayer" .. tostring(id), DisplayName = first, Parent = players}
  profiles[tostring(id)] = second
  users[id] = player
  players.PlayerAdded.handler(player)
 elseif op == "leave" and users[id] then
  players.PlayerRemoving.handler(users[id])
  users[id].Parent = nil
  users[id] = nil
  profiles[tostring(id)] = nil
 elseif op == "action" and users[id] then
  action.OnServerEvent.handler(users[id], first, second)
 elseif op == "replay" or op == "review" or op == "reviewFrame" then
  local reviewing=op~="replay"
  local frameOnly=op=="reviewFrame"
  local variant,moves=first,second
  if reviewing then variant,moves=first.variant,first.moves end
  local engine=modules.ChessEngine
  if variant~="chess" then error("Unsupported chess variant.") end
  local state=engine.initial()
  local setup=reviewing and first.setup
  if setup and setup.board then
   state={board=setup.board,turn=setup.turn or "w",castling=setup.castling or {},ep=setup.ep,
    halfmove=setup.halfmove or 0,fullmove=setup.fullmove or 1,history={},positions={}}
   state.positions[engine.positionKey(state)]=1
  end
  local function snapshot()
   if not reviewing then return state.board end
   local view=engine.public(state)
   local last=state.history and state.history[#state.history]
   view.lastCapture=last and last.captured
   view.san=last and last.san
   view.history=nil
    view.openingKey=engine.positionKey(state)
    view.analysis={castling=state.castling,ep=state.ep,positions=state.positions}
   return view
  end
  local positions=not frameOnly and {snapshot()}
  for _,entry in ipairs(moves) do
   if reviewing and entry.c and state.turn~=entry.c then error("Match history is out of turn.") end
   local found=false
   for _,move in ipairs(engine.legalMoves(state,entry.f,entry.c or state.turn)) do
    if move.to==entry.t then
     if move.promotion then move.promotion=entry.p or "Q" end
     state=engine.applyRecorded(state,move)
     if positions then table.insert(positions,snapshot()) end
     found=true
     break
    end
   end
   if reviewing and not found then error("Match history could not be replayed.") end
  end
  if frameOnly then return snapshot() end
  return positions
 end
 local events = outgoing
 outgoing = {}
 return events
end
