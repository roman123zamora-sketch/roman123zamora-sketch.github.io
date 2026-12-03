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
 if op=="reviewMove" or op=="practiceMove" or op=="practicePosition" or op=="practiceKey" then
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
  if op=="reviewMove" then return modules.BotEngine.reviewMove(engine,state,first.move,first.deep,first.classification,false,first.practice,first.live,first.refine) end
  for _,move in ipairs(legal) do
   if move.from==first.move.from and move.to==first.move.to and move.promotion==first.move.promotion then
    local after=engine.apply(state,move)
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
 if op == "bestMove" then
  local state=first.state
  local engine=modules.ChessEngine
  if state.analysis then
   state.castling=state.analysis.castling
   state.ep=state.analysis.ep
   state.positions=state.analysis.positions
  end
  local status=engine.status(state)
  return {move=(status=="playing" or status=="check") and modules.BotEngine.reviewHint(engine,state) or nil}
 end
 if op=="botPreview" then
  local bot=modules.BotRoster[first.botId]
  if not bot then return nil end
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
  local move,details=modules.BotPersonality.choose(engine,modules.BotEngine,state,bot,{
   book=modules.OpeningBook,families=modules.OpeningFamilies,random=random,trace=true,
   nodes=first.nodes,snapshots=first.snapshots
  })
  return {move=move,details=details}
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
  local function notation(move,legal)
   local kind=string.sub(state.board[move.from],2,2)
   if move.special=="castleK" then return "O-O" end
   if move.special=="castleQ" then return "O-O-O" end
   local capture=state.board[move.to]~=nil or move.special=="enpassant"
   local head=kind=="P" and (capture and string.sub(move.from,1,1) or "") or kind
   if kind~="P" then
    local ambiguous,sameFile,sameRank=false,false,false
    for _,other in ipairs(legal) do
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
   if first.opening then
    frame.key=engine.positionKey(state)
    if move then attacks[move.to]=engine.attacksFrom(state,move.to) end
   end
   return frame
  end
  local frames={describe()}
  for _,intent in ipairs(first.line or {}) do
   local chosen,san
   local legal=frames[#frames].legal
   for _,move in ipairs(legal) do
    if type(intent)=="string" then
     local token=notation(move,legal)
     if token==string.gsub(intent,"[+#]$","") then chosen=move; san=token; break end
    elseif move.from==intent.from and move.to==intent.to and move.promotion==intent.promotion then
     chosen=move
     if first.opening then san=notation(move,legal) end
     break
    end
   end
   if not chosen then error("Invalid course move: "..(type(intent)=="string" and intent or intent.from.."-"..intent.to)) end
   state=engine.apply(state,chosen)
   local frame=describe(chosen)
   if first.opening then
    local status=frame.state.status
    frame.san=san..(status=="checkmate" and "#" or engine.inCheck(state,state.turn) and "+" or "")
    if type(intent)=="string" and frame.san~=intent then error("Expected "..intent.." but the engine found "..frame.san) end
   end
   table.insert(frames,frame)
  end
  local promotions={}
  if first.promotion then
   local original=state
   for _,move in ipairs(frames[#frames].legal) do
    if move.from==first.promotion.from and move.to==first.promotion.to and move.promotion then
     state=engine.apply(original,move)
     promotions[move.promotion]=describe(move)
    end
   end
  end
  local alternatives={}
  if first.explore then
   local original=state
   for _,move in ipairs(frames[#frames].legal) do
    if move.from==first.explore.from and not move.promotion then
     state=engine.apply(original,move)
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
 elseif op == "replay" or op == "review" then
  local reviewing=op=="review"
  local variant,moves=first,second
  if reviewing then variant,moves=first.variant,first.moves end
  local engine=modules.ChessEngine
  if variant~="chess" then error("Unsupported chess variant.") end
  local state=engine.initial()
  local function snapshot()
   if not reviewing then return state.board end
   local view=engine.public(state)
   local last=state.history and state.history[#state.history]
   view.lastCapture=last and last.captured
   view.history=nil
    view.openingKey=engine.positionKey(state)
    view.analysis={castling=state.castling,ep=state.ep,positions=state.positions}
   return view
  end
  local positions={snapshot()}
  for _,entry in ipairs(moves) do
   if reviewing and entry.c and state.turn~=entry.c then error("Match history is out of turn.") end
   local found=false
   for _,move in ipairs(engine.legalMoves(state,entry.f,entry.c or state.turn)) do
    if move.to==entry.t then
     if move.promotion then move.promotion=entry.p or "Q" end
     state=engine.apply(state,move)
     table.insert(positions,snapshot())
     found=true
     break
    end
   end
   if reviewing and not found then error("Match history could not be replayed.") end
  end
  return positions
 end
 local events = outgoing
 outgoing = {}
 return events
end
