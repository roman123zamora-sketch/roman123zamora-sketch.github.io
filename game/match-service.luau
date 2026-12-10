-- Server-owned matchmaking, chess state, bot games, Elo and player profiles.
local Players=game:GetService("Players")
local ReplicatedStorage=game:GetService("ReplicatedStorage")
local DataStoreService=game:GetService("DataStoreService")
local HttpService=game:GetService("HttpService")
local root=ReplicatedStorage:WaitForChild("ExaltedChess")
local Chess=require(root.Modules.ChessEngine)
local Bot=require(root.Modules.BotEngine)
local Themes=require(root.Modules.ThemeLibrary)
local remotes=root:WaitForChild("Remotes")
local Action=remotes:WaitForChild("Action")
local Update=remotes:WaitForChild("Update")
-- GetDataStore throws (and kills this whole script) when Studio API access is disabled.
-- Guard it so the game is fully playable even without DataStore persistence.
local Profiles
local storeOk,store=pcall(function() return DataStoreService:GetDataStore("ExaltedChessProfile_v2") end)
if storeOk then Profiles=store else warn("[ExaltedChess] DataStore unavailable, profiles will not persist: "..tostring(store)) end
local matches,playerMatch,lastMatchId={},{},{}
local queue,queueControls={},{}
local inviteRooms, playerRoom = {}, {}
local challengeOffers={}
local profileCache={}
local defaultProfile={chessElo=400,matchSeason=1,allTimeCaptures=0,history={},equippedBoard="classic"}
local function copy(t) local r={}; for k,v in pairs(t) do r[k]=type(v)=="table" and copy(v) or v end; return r end
local function send(p,kind,data) if p and p.Parent then if typeof(p)=="Instance" then Update:FireClient(p,kind,data) end end end
local function historyId(history)
 while true do
  local id=HttpService:GenerateGUID(false)
  local used=false
  for _,record in ipairs(history) do
   if type(record)=="table" and record.id==id then used=true; break end
  end
  if not used then return id end
 end
end
local function getProfile(p)
 local id=tostring(p.UserId); if profileCache[id] then return profileCache[id] end
 local profile=copy(defaultProfile); local ok,saved=false,nil
 if Profiles then ok,saved=pcall(function() return Profiles:GetAsync(id) end) end
 if ok and type(saved)=="table" then for k,v in pairs(saved) do profile[k]=v end end
 profile.botStars=nil; profile.leaguePoints=nil; profile.league=nil
 local needsCaptureReset=profile.captureStatsVersion~=1
 profile.allTimeCaptures=needsCaptureReset and 0 or math.max(0,math.floor(tonumber(profile.allTimeCaptures) or 0))
 profile.captureStatsVersion=1
 profile.pieceStorage=nil; profile.ownedBoards=nil
 profile.chessElo=tonumber(profile.chessElo) or 400; profile.history=type(profile.history)=="table" and profile.history or {}
 for _,record in ipairs(profile.history) do
  if type(record)=="table" and not record.id then record.id=historyId(profile.history) end
 end
 profile.equippedBoard=Themes.defaultTheme
 profileCache[id]=profile
 if ok and (needsCaptureReset or (type(saved)=="table" and (saved.equippedBoard~=profile.equippedBoard or saved.pieceStorage~=nil or saved.ownedBoards~=nil))) then
  pcall(function() Profiles:SetAsync(id,profile) end)
 end
 return profile
end
local function saveProfile(p)
 local profile=profileCache[tostring(p.UserId)]; if profile and Profiles then pcall(function() Profiles:SetAsync(tostring(p.UserId),profile) end) end
end
local function profileView(p)
 local v=getProfile(p); local history={}
 for _,record in ipairs(v.history) do if type(record)=="table" and (record.v==nil or record.v=="chess") then table.insert(history,record) end end
 return {ranked=v.ranked,chessElo=v.chessElo,allTimeCaptures=v.allTimeCaptures,history=history,equippedBoard=v.equippedBoard}
end
local function sideName(side) return ({w="White",b="Black"})[side] or side end
local function matchPlayersPayload(m)
 local names,ratings,avatars={},{},{}
 for _,other in ipairs(m.players) do
  local color=m.sides[other.UserId]; names[color]=other.DisplayName or other.Name
  local prof=getProfile(other); ratings[color]=prof.chessElo; avatars[color]=prof.avatar
 end
 if m.mode=="bot" then names[m.botSide]=m.botName; ratings[m.botSide]=m.botRating end
 return names,ratings,avatars
end
local function legalTarget(m,move)
 return {to=move.to,promotion=move.promotion,special=move.special,rookFrom=move.rookFrom,rookTo=move.rookTo,
  capture=m.state.board[move.to]~=nil or move.special=="enpassant"}
end
local function pair(m,recipient,terminal)
 if not recipient then m.revision=(m.revision or 0)+1 end
 local state=Chess.public(m.state); local players,ratings,avatars=matchPlayersPayload(m)
 if m.botMode=="guided" or m.mode=="guidedOnline" or m.features and (m.features.eval or m.features.grades) then
  state.openingKey=Chess.positionKey(m.state)
  state.analysis={castling=m.state.castling,ep=m.state.ep,positions=m.state.positions}
 end
 state.terminal=terminal or state.status=="checkmate" or state.status=="stalemate" or state.status=="draw"
 local legalBySource={}
 if not state.terminal then
  local e=Chess
  local humanTurn=false
  for _,p in ipairs(m.players) do if m.sides[p.UserId]==m.state.turn then humanTurn=true; break end end
  if humanTurn then
   for _,move in ipairs(e.allLegal(m.state)) do
    local targets=legalBySource[move.from] or {}
    table.insert(targets,legalTarget(m,move))
    legalBySource[move.from]=targets
   end
  end
 end
 for _,p in ipairs(recipient and {recipient} or m.players) do
  if not (m.resultsSent and m.resultsSent[p.UserId]) then send(p,"state",{matchId=m.id,startedAt=m.startedAt,revision=m.revision,mode=m.mode,setup=m.setup,botMode=m.botMode,guidedChallenge=(m.mode=="guidedOnline" or m.features) and { features=m.features,gradesHidden=m.gradesHidden,remaining=3-(m.guidedRequests[p.UserId] or 0),request=m.guidedRequest,hidden=m.evalHidden,notice=m.guidedNotice } or nil,variant="chess",level=m.botRating,botId=m.botId,avatars=avatars,ratings=ratings,clocks=m.clocks,baseSeconds=m.rematchControl and m.rematchControl.baseSeconds,increment=m.increment,turnStarted=m.turnStarted,serverTime=workspace:GetServerTimeNow(),side=m.sides[p.UserId],legalBySource=m.sides[p.UserId]==m.state.turn and legalBySource or nil,players=players,state=state,opponent=m.mode=="bot" and m.botName or "Opponent"}) end
 end
 return state
end
local function expected(a,b) return 1/(1+10^((b-a)/400)) end
local function rankedCategory(m)
 if m.mode~="online" or m.setup then return nil end
 local base=m.rematchControl and m.rematchControl.baseSeconds or 180
 return base<180 and "bullet" or base<600 and "blitz" or "rapid"
end
local function updateOnlineRatings(m,winner)
 if m.mode=="online" and not m.setup then
  local p1,p2=m.players[1],m.players[2]; if not p1 or not p2 then return end
  local r1=getProfile(p1); local r2=getProfile(p2); local a,b=r1.chessElo,r2.chessElo
  local s1=winner==nil and .5 or (m.sides[p1.UserId]==winner and 1 or 0)
  local category=rankedCategory(m)
  local function record(profile)
   profile.ranked=profile.ranked or {}
   local row=profile.ranked[category] or {rating=400,wins=0,draws=0,losses=0}
   profile.ranked[category]=row
   return row
  end
  local first,second=record(r1),record(r2)
  local ar,br=first.rating,second.rating
  local results={{first,s1,ar,br},{second,1-s1,br,ar}}
  for _,entry in ipairs(results) do
   local row,score,rating,opponent=table.unpack(entry)
   row.rating=math.max(100,math.floor(rating+32*(score-expected(rating,opponent))+.5))
   local field=score==1 and "wins" or score==0 and "losses" or "draws"
   row[field]+=1
  end
  local k=32; r1.chessElo=math.max(100,math.floor(a+k*(s1-expected(a,b))+.5)); r2.chessElo=math.max(100,math.floor(b+k*((1-s1)-expected(b,a))+.5))
  for _,p in ipairs({p1,p2}) do
   saveProfile(p); send(p,"profile",profileView(p))
  end
 end
end
-- Game history: store the last 20 finished matches per player so they can replay them move by move.
local function recordHistory(m,p,side,result,reason)
 if #(m.state.history or {})==0 then return end
 local prof=getProfile(p)
 local moves={}
 for _,mv in ipairs(m.state.history) do table.insert(moves,{c=mv.color,f=mv.from,t=mv.to,p=mv.promotion,san=mv.san,number=mv.number}) end
 local opp={}
 if m.mode=="bot" then opp={m.botName}
 else for _,o in ipairs(m.players) do if o~=p then table.insert(opp,o.DisplayName or o.Name) end end end
 prof.history=prof.history or {}
 table.insert(prof.history,1,{id=historyId(prof.history),v="chess",mode=m.mode,setup=m.setup,startedAt=m.startedAt,category=rankedCategory(m),botMode=m.botMode,botRating=m.botRating,botId=m.botId,result=result,reason=reason,ts=os.time(),side=side,opp=table.concat(opp,", "),moves=moves})
 while #prof.history>20 do table.remove(prof.history,#prof.history) end
 saveProfile(p); send(p,"profile",profileView(p))
end
local function finish(m,winner,reason)
 if m.over then return end; m.over=true; m.botGeneration+=1
 local sideToMove=m.state.turn
 if m.clocks and m.clocks[sideToMove] then
  local elapsed=math.max(0,workspace:GetServerTimeNow()-m.turnStarted)
  m.clocks[sideToMove]=math.max(0,m.clocks[sideToMove]-elapsed)
 end
 updateOnlineRatings(m,winner)
 for _,p in ipairs(m.players) do
  local side=m.sides[p.UserId]; local win=winner and side==winner
  local res=win and "win" or (winner) and "loss" or "draw"
  if m.noResult and m.noResult[p.UserId] then m.resultsSent[p.UserId]=true; playerMatch[p.UserId]=nil
  elseif not m.resultsSent[p.UserId] then
  send(p,"result",{matchId=m.id,result=res,reason=reason,clocks=m.clocks,final=true})
  recordHistory(m,p,side,res,reason)
  m.resultsSent[p.UserId]=true; playerMatch[p.UserId]=nil; lastMatchId[p.UserId]=m.id
  else send(p,"result",{matchId=m.id,result=res,reason=reason,clocks=m.clocks,final=true}) end
 end
end
local function clearQueue(p,q)
 for i=#q,1,-1 do if q[i]==p then table.remove(q,i) end end
end
local function timeControl(data)
 local input=type(data)=="table" and data or {}
 return {baseSeconds=math.clamp(tonumber(input.baseSeconds) or 180,60,900),
  increment=math.clamp(tonumber(input.increment) or 0,0,10)}
end
local startChessReply
local function newMatch(players,mode,setting,botMode,restored)
 local occupied={}
 for _,p in ipairs(players) do
  local existing=matches[playerMatch[p.UserId]]
  if occupied[p.UserId] or playerRoom[p.UserId] or (existing and not existing.over) then
   for _,member in ipairs(players) do send(member,"reject",{reason="A player is already in a match."}) end
   return
  end
  occupied[p.UserId]=true
 end
 for _,p in ipairs(players) do
  local priorId=lastMatchId[p.UserId]
  local prior=matches[priorId]
  if prior and prior.mode=="bot" then
   matches[priorId]=nil
   lastMatchId[p.UserId]=nil
  end
  clearQueue(p,queue); queueControls[p.UserId]=nil
 end
 local id=HttpService:GenerateGUID(false); local sides={}
 local bot,botSide,botRating,botId
 local custom=type(setting)=="table" and setting.setup
 if mode=="bot" then
  local config=type(setting)=="table" and setting or {rating=setting}
  botId=config.botId
  bot=modules.BotRoster[botId]
  sides[players[1].UserId]=config.side=="b" and "b" or "w"
  botSide=sides[players[1].UserId]=="b" and "w" or "b"
  botRating=bot and bot.rating or Bot.clampRating(config.rating)
 elseif custom then
  for _,p in ipairs(players) do sides[p.UserId]=p.UserId==setting.host and setting.hostSide or (setting.hostSide=="w" and "b" or "w") end
 else
  local colors={"w","b"}
  for i=#colors,2,-1 do local j=math.random(i); colors[i],colors[j]=colors[j],colors[i] end
  for i,p in ipairs(players) do sides[p.UserId]=colors[i] end
 end
 local m={id=id,startedAt=workspace:GetServerTimeNow(),players=players,mode=mode,botMode=botMode,sides=sides,resultsSent={},state=Chess.initial(),snapshots={},humanTurns={},over=false,botGeneration=0,botRating=botRating,bot=bot,botSide=botSide,botId=botId,botName=bot and bot.name or "Exalted Bot",botConfig=botSide and {botId=botId,rating=botRating,side=botSide=="w" and "b" or "w"} or nil}
 if mode=="guidedOnline" or custom then m.guidedRequests={} end
 if custom then
  m.state=Chess.customPosition(custom)
  m.setup=custom
  m.features=setting.features or {}
  m.evalHidden=not m.features.eval
  m.gradesHidden=not m.features.grades
  m.rematchControl=setting
 elseif mode=="online" then
  local control=timeControl(setting)
  control.private=type(setting)=="table" and setting.private==true
  local base=control.baseSeconds
  m.clocks={w=base,b=base}
  m.clockSide=m.state.turn
  m.increment=control.increment
  m.turnStarted=workspace:GetServerTimeNow()
  if not control.private then m.firstDeadline=m.turnStarted+20 end
  m.rematchControl=control
 end
 if restored then
  m.state=restored.state; m.snapshots=restored.snapshots; m.humanTurns=restored.humanTurns
  m.startedAt=restored.startedAt or m.startedAt
 end
 matches[id]=m; for _,p in ipairs(players) do playerMatch[p.UserId]=id end
 local state=pair(m)
 if custom and state.terminal then
  finish(m,state.status=="checkmate" and (state.turn=="w" and "b" or "w") or nil,
   state.status=="checkmate" and "Checkmate" or state.drawReason or "Stalemate")
 elseif mode=="bot" then startChessReply(m) end
 return m
end
local function showInvite(room, recipient)
 for _,member in ipairs(room.players) do
  if not recipient or member==recipient then
   send(member,"inviteRoom",{code=room.code,variant="chess",
    guided=room.mode=="guidedOnline",setup=room.control.setup,hostSide=room.control.hostSide,count=#room.players,needed=room.needed,baseSeconds=room.control.baseSeconds,increment=room.control.increment,
    host=member==room.players[1]})
  end
 end
end

local function closeInvite(room, reason)
 inviteRooms[room.code]=nil
 for _,member in ipairs(room.players) do
  playerRoom[member.UserId]=nil
  if reason then send(member,"inviteClosed",{reason=reason}) end
 end
end

local function leaveInvite(player)
 local room=playerRoom[player.UserId]
 if not room then return end
 if room.players[1]==player then closeInvite(room,"The host closed the challenge."); return end
 for index,member in ipairs(room.players) do
  if member==player then table.remove(room.players,index); break end
 end
 playerRoom[player.UserId]=nil
 send(player,"inviteClosed",{})
 showInvite(room)
end

local function snapshot(m) table.insert(m.snapshots,m.state) end
local function publish(m)
 local state=pair(m)
 local status,reason=state.status,state.drawReason
 if status=="checkmate" then finish(m,m.state.turn=="w" and "b" or "w","Checkmate")
 elseif status=="stalemate" then finish(m,nil,"Stalemate")
 elseif status=="draw" then finish(m,nil,reason) end
end
-- First-move tracking: has this side made any move yet (used for the 20s abort window).
local function hasMoved(m,side)
 for _,mv in ipairs(m.state.history) do if mv.color==side then return true end end
 return false
end
-- Clean abort of a 1v1 match: no rating change, no pieces, no winner. Match simply ends.
local function abortMatch(m,side)
 if m.over then return end
 m.over=true; m.botGeneration+=1
 local turn=m.state.turn
 m.clocks[turn]=math.max(0,m.clocks[turn]-math.max(0,workspace:GetServerTimeNow()-m.turnStarted))
 for _,p in ipairs(m.players) do
 if not m.resultsSent[p.UserId] then
 local mine=m.sides[p.UserId]==side
 send(p,"result",{matchId=m.id,result="aborted",reason=mine and "You aborted" or "Opponent aborted",clocks=m.clocks,final=true})
 m.resultsSent[p.UserId]=true; playerMatch[p.UserId]=nil; lastMatchId[p.UserId]=m.id
 end
 end
end
local function botTurnIsCurrent(m,generation,position)
 return not m.over and m.botGeneration==generation and m.state==position
end

local function searchBot(m,engine,generation,rating)
 local position=m.state
 local options={gameplay=true}
 if task.cooperativeSearch then
  options.checkpoint=function()
   task.wait(0)
   return botTurnIsCurrent(m,generation,position)
  end
 end
 local move,details
 if m.bot then
  options.book=modules.OpeningBook
  options.families=modules.OpeningFamilies
  options.snapshots=m.snapshots
  if m.bot.id=="toxic-bot" and #position.history>=6 then
   local total,count=0,0
   for i=math.max(2,#position.history-7),#position.history do
    if position.history[i].color~=m.botSide and m.snapshots[i] then
     local played=m.snapshots[i+1] or position
     if played then
      total+=math.max(0,(Bot.evaluatePosition(played)+Bot.evaluatePosition(m.snapshots[i])))
      count+=1
     end
    end
   end
   options.playerEstimate=count>0 and total/count or nil
  end
  move,details=modules.BotPersonality.choose(engine,Bot,position,m.bot,options)
 else move,details=Bot.choose(engine,position,rating,options) end
 if not botTurnIsCurrent(m,generation,position) then return nil,nil,false end
 return move,details,true
end

local BOT_THINK_SECONDS=1

-- Mark known openings here. Other move grades run in the client's analysis worker.
local function markBookMove(before,move,entry)
 local book=modules.OpeningBook[Chess.positionKey(before)]
 local moveKey=move.from..move.to..(move.promotion or "")
 if book and table.find(book,moveKey) then entry.bookMove=true end
end

local function runChessBot(m,generation)
 task.wait(BOT_THINK_SECONDS)
 if m.over or m.botGeneration~=generation or m.state.turn~=m.botSide then return end
 local move,details,current=searchBot(m,Chess,generation,m.botRating)
 if not current then return end
 if not move then publish(m); return end
 if details.score and details.score<=0 then
  local claim=Chess.claimReason(m.state) or Chess.claimReason(m.state,move)
  if claim then finish(m,nil,claim); return end
 end
 snapshot(m)
 local before=m.state
 m.state=Chess.applyRecorded(before,move)
 if m.botMode=="guided" then
  markBookMove(before,move,m.state.history[#m.state.history])
 end
 publish(m)
end
local function findMove(engine,state,data)
 if type(data)~="table" or type(data.from)~="string" or type(data.to)~="string" then return end
 local promotion=({Q="Q",R="R",B="B",N="N"})[data.promotion] or "Q"
 for _,move in ipairs(engine.legalMoves(state,data.from)) do
  if move.to==data.to then
   if not move.promotion or move.promotion==promotion then return move end
  end
 end
end

local function matchesRequest(m,data)
 return not data or ((not data.matchId or data.matchId==m.id) and
  (data.revision==nil or data.revision==m.revision))
end

local function claimDraw(p,data)
 local m=matches[playerMatch[p.UserId]]
 if not m or m.over or m.sides[p.UserId]~=m.state.turn then
  send(p,"reject",{reason="A draw cannot be claimed right now."})
  return
 end
 if not matchesRequest(m,data) then send(p,"reject",{reason="The position changed. Try again."}); return end
 local hasMove=data and data.from
 local move=hasMove and findMove(Chess,m.state,data) or nil
 local reason
 if not hasMove or move then reason=Chess.claimReason(m.state,move) end
 if reason then finish(m,nil,reason)
 else send(p,"reject",{reason="A draw cannot be claimed for that position."}) end
end

startChessReply=function(m)
 if not m.over and m.state.turn==m.botSide then
  m.botGeneration+=1
  task.spawn(runChessBot,m,m.botGeneration)
 end
end

local function requestMove(p,data)
 local id=playerMatch[p.UserId]; local m=id and matches[id]
 if not m or m.over or type(data)~="table" or not matchesRequest(m,data) then
  send(p,"reject",{reason="The position changed. Try again."})
  return
 end
 local side=m.sides[p.UserId]
 if side~=m.state.turn then send(p,"reject",{reason="It is not your turn."}); return end
 local engine=Chess
 local chosen=findMove(engine,m.state,data)
 if not chosen then send(p,"reject",{reason="Illegal move"}); return end
 local to=chosen.to
 if m.clocks and m.mode=="online" then
  local now=workspace:GetServerTimeNow(); local elapsed=math.max(0,now-m.turnStarted); local remaining=m.clocks[side]-(data.premove==true and math.max(.1,elapsed) or elapsed)
  if remaining<=0 then
   finish(m,side=="w" and "b" or "w","Timeout")
   return
  end
  m.clocks[side]=remaining+m.increment; m.turnStarted=now; m.firstDeadline=nil
 end
 if m.mode=="bot" then table.insert(m.humanTurns,#m.snapshots+1) end
 local capturedTarget=m.state.board[to]~=nil or chosen.special=="enpassant"
 local before=m.state
 snapshot(m); m.botGeneration+=1; m.state=engine.applyRecorded(m.state,chosen)
 if m.botMode=="guided" or m.mode=="guidedOnline" then
  markBookMove(before,chosen,m.state.history[#m.state.history])
 end
 if m.guidedRequest and m.guidedRequest.kind~="hide" and m.guidedRequest.kind~="hideGrades" then
  m.guidedRequest=nil
  m.guidedNotice="The position changed before the request was answered."
 end
 if m.clocks then m.clockSide=m.state.turn end
 if capturedTarget and m.mode~="guidedOnline" and not m.setup then
  local profile=getProfile(p)
  profile.allTimeCaptures+=1
  saveProfile(p); send(p,"profile",profileView(p))
 end
 if not m.over and m.clocks and m.mode=="online" then
  local nextSide=m.state.turn
  if not hasMoved(m,nextSide) and not m.rematchControl.private then m.firstDeadline=m.turnStarted+20 end
 end
 publish(m)
 if m.mode=="bot" and not m.over and m.state.turn==m.botSide then
  startChessReply(m)
 end
end
local function undo(p)
 local id=playerMatch[p.UserId]; local m=id and matches[id]
 if not m or m.mode~="bot" or m.over or #m.humanTurns==0 then return end
 m.botGeneration+=1
 local target=table.remove(m.humanTurns)
 m.state=copy(m.snapshots[target]); for i=#m.snapshots,target,-1 do m.snapshots[i]=nil end
 send(p,"undoState",{}); pair(m)
end
local function isQueued(p,q) for _,queued in ipairs(q) do if queued==p then return true end end; return false end
local function makeQueueMatch(p,q,mode,count)
 table.insert(q,p)
 local function excludes(first,second)
  local settings=queueControls[first.UserId]
  local previous=settings and settings.exclude
  return previous and previous.sides[second.UserId]~=nil
 end
 local group={p}
 local requested=queueControls[p.UserId]
 for _,other in ipairs(q) do
  local settings=queueControls[other.UserId]
  if other~=p and settings.baseSeconds==requested.baseSeconds and settings.increment==requested.increment then
   local compatible=true
   for _,member in ipairs(group) do
    if excludes(member,other) or excludes(other,member) then compatible=false; break end
   end
   if compatible then table.insert(group,other) end
   if #group==count then break end
  end
 end
 if #group==count then
  local oldest
  for _,other in ipairs(q) do
   if table.find(group,other) then oldest=other; break end
  end
  local control=queueControls[oldest.UserId]
  for _,member in ipairs(group) do clearQueue(member,q); queueControls[member.UserId]=nil end
  local ordered={}
  for _,member in ipairs(group) do
   if member~=p then table.insert(ordered,member) end
  end
  table.insert(ordered,p)
  newMatch(ordered,mode,control)
 else send(p,"queued",{players=#group,needed=count}) end
end
Action.OnServerEvent:Connect(function(p,kind,data)
 if playerRoom[p.UserId] and (kind=="bot" or kind=="queue"
  or kind=="challenge" or kind=="challengeRespond" or kind=="rematch" or kind=="rematchRespond") then
  send(p,"reject",{reason="Leave your challenge before starting another match."}); return
 end
 if kind=="rename" then p.DisplayName=data
 elseif kind=="profile" then send(p,"profile",profileView(p))
 elseif kind=="deleteHistoryMatch" then
  local profile=getProfile(p)
  local id=type(data)=="table" and data.id
  if type(id)=="string" then
   for index,record in ipairs(profile.history) do
    if record.id==id then
     table.remove(profile.history,index)
     saveProfile(p)
     break
    end
   end
  end
  send(p,"profile",profileView(p))
 elseif kind=="clearBotHistory" then
  local profile=getProfile(p)
  local history={}
  for _,record in ipairs(profile.history) do
   if record.mode~="bot" then table.insert(history,record) end
  end
  profile.history=history
  saveProfile(p); send(p,"profile",profileView(p))
 elseif kind=="resume" then
  send(p,"profile",profileView(p))
  local m=matches[playerMatch[p.UserId]]
  if m and not m.over then pair(m,p) end
  if playerRoom[p.UserId] then showInvite(playerRoom[p.UserId],p) end
 elseif kind=="avatar" and type(data)=="string" and (data=="guest" or data:match("^[wb][PNBRQK]$")) then
  local profile=getProfile(p)
  profile.avatar=data
  saveProfile(p)
  local m=matches[playerMatch[p.UserId]]
  if m then
   for _,player in ipairs(m.players) do send(player,"avatars",{matchId=m.id,side=m.sides[p.UserId],avatar=data}) end
  end
 elseif kind=="equipBoard" then
  local id=type(data)=="table" and data.id or nil
  if type(id)~="string" or (id~="" and not Themes.exists(id)) then return end
  local prof=getProfile(p)
  prof.equippedBoard=Themes.defaultTheme; saveProfile(p); send(p,"profile",profileView(p))
 elseif kind=="resumeBot" then
  if not task.cooperativeSearch or playerMatch[p.UserId] or type(data)~="table" or type(data.moves)~="table" then return end
  local restored={state=Chess.initial(),snapshots={},humanTurns={},startedAt=tonumber(data.startedAt)}
  for _,intent in ipairs(data.moves) do
   local state=restored.state
   local status=Chess.status(state)
   if status~="playing" and status~="check" then return end
   local move=findMove(Chess,state,intent)
   if not move then return end
   table.insert(restored.snapshots,state)
   if state.turn==(data.side=="b" and "b" or "w") then table.insert(restored.humanTurns,#restored.snapshots) end
   restored.state=Chess.applyRecorded(state,move)
  end
  local status=Chess.status(restored.state)
  if status~="playing" and status~="check" then return end
  if data.botMode=="guided" then
   local history=restored.state.history
   for index=math.max(1,#history-1),#history do
    markBookMove(restored.snapshots[index],history[index],history[index])
   end
  end
  newMatch({p},"bot",data,data.botMode=="guided" and "guided" or nil,restored)
 elseif kind=="bot" then
  if playerMatch[p.UserId] then
   send(p,"reject",{reason="Leave the current match before starting another."})
   return
  end
  newMatch({p},"bot",data,data and data.botMode=="guided" and "guided" or nil)
 elseif kind=="queue" then
  if playerMatch[p.UserId] or isQueued(p,queue) then return end
  queueControls[p.UserId]=timeControl(data)
  if type(data)=="table" and data.newOpponent==true then queueControls[p.UserId].exclude=matches[lastMatchId[p.UserId]] end
  makeQueueMatch(p,queue,"online",2)
 elseif kind=="createInvite" or kind=="joinInvite" then
  if playerMatch[p.UserId] then send(p,"reject",{reason="Leave the current match before joining a challenge."}); return end
  if type(data)~="table" or type(data.code)~="string" or #data.code~=36 then
   send(p,"reject",{reason="This challenge link is invalid."}); return
  end
  local current=playerRoom[p.UserId]
  if current then
   if kind=="createInvite" or current.code==data.code then showInvite(current,p)
   else send(p,"reject",{reason="Leave your current challenge first."}) end
   return
  end
  local room
  if kind=="createInvite" then
   if inviteRooms[data.code] then return end
   room={code=data.code,mode=data.guided==true and "guidedOnline" or "online",needed=2,players={},
    expires=workspace:GetServerTimeNow()+1800,control=timeControl(data)}
   room.control.private=true
   if data.custom==true then
    local position,reason=Chess.customPosition(data.setup)
    if not position or (data.hostSide~="w" and data.hostSide~="b") then
     send(p,"reject",{reason=reason or "Choose which color you want to play."}); return
    end
    room.mode="online"
    local features={}
    for _,key in ipairs({"eval","grades","undo","reset","hide","hideGrades"}) do
     features[key]=type(data.features)=="table" and data.features[key]==true
    end
    room.control={private=true,setup={board=position.board,turn=position.turn},host=p.UserId,hostSide=data.hostSide,features=features}
   end
   inviteRooms[data.code]=room
  else
   room=inviteRooms[data.code]
   if not room or room.expires<=workspace:GetServerTimeNow() then
    send(p,"reject",{reason="This challenge is full, closed, or expired."}); return
   end
  end
  clearQueue(p,queue); queueControls[p.UserId]=nil
  table.insert(room.players,p); playerRoom[p.UserId]=room
  if #room.players==room.needed then
   closeInvite(room)
   newMatch(room.players,room.mode,room.control)
  else showInvite(room) end
 elseif kind=="guidedRequest" or kind=="guidedResponse" then
  local m=matches[playerMatch[p.UserId]]
  if not m or m.over or (m.mode~="guidedOnline" and not m.features) or type(data)~="table" or data.matchId~=m.id then return end
  local from=m.sides[p.UserId]
  if kind=="guidedRequest" then
   local request=data.request
   local allowed=(not m.features and request~="hideGrades") or (m.features and m.features[request]==true)
   if not allowed or not matchesRequest(m,data) or m.guidedRequest or (m.guidedRequests[p.UserId] or 0)>=3 or
      not (request=="undo" and #m.snapshots>0 or request=="reset" and #m.snapshots>0 or
       request=="hide" and not m.evalHidden or request=="hideGrades" and not m.gradesHidden) then return end
   m.guidedRequests[p.UserId]=(m.guidedRequests[p.UserId] or 0)+1
   m.guidedRequest={kind=request,from=from,id=HttpService:GenerateGUID(false)}
   m.guidedNotice=nil
  else
   local request=m.guidedRequest
   if not request or request.from==from or data.requestId~=request.id then return end
   m.guidedRequest=nil
   if data.accept==true then
    if request.kind=="hide" then
     m.evalHidden=true
     m.guidedNotice="Evaluation bar hidden for both players."
    elseif request.kind=="hideGrades" then
     m.gradesHidden=true
     m.guidedNotice="Move classifications hidden for both players."
    elseif request.kind=="undo" then
     m.state=table.remove(m.snapshots)
     m.guidedNotice="Last move taken back."
    else
     m.state=m.setup and Chess.customPosition(m.setup) or Chess.initial()
     m.snapshots={}
     m.guidedNotice="The game restarted."
    end
    if request.kind=="undo" or request.kind=="reset" then pair(m); return end
   else m.guidedNotice="Request declined." end
  end
  for _,member in ipairs(m.players) do pair(m,member) end
 elseif kind=="leaveInvite" then
  leaveInvite(p)
 elseif kind=="challenge" then
  if playerMatch[p.UserId] or type(data)~="table" then return end
  local control=timeControl(data)
  if data.userId then
   local target=Players:GetPlayerByUserId(tonumber(data.userId) or 0) or _G.EXMocks and _G.EXMocks[tonumber(data.userId) or 0]
   if not target or target==p or playerRoom[target.UserId] or playerMatch[target.UserId] or challengeOffers[target.UserId] then send(p,"challengeDeclined",{}) return end
   challengeOffers[target.UserId]={from=p,control=control}
   send(target,"challengeOffer",{name=p.DisplayName or p.Name,mode="online"})
  end
 elseif kind=="challengeRespond" then
  local accept=data and data.accept
  local offer=challengeOffers[p.UserId]
  if offer then
   challengeOffers[p.UserId]=nil
   if accept and offer.from.Parent and not playerMatch[p.UserId] and not playerMatch[offer.from.UserId] then
    newMatch({offer.from,p},"online",offer.control)
   else send(offer.from,"challengeDeclined",{}) end
  end
 elseif kind=="reset" then
  local m=matches[playerMatch[p.UserId]]
  if m and not m.over and m.mode=="bot" then
   m.over=true; m.botGeneration+=1
   matches[m.id]=nil
   newMatch({p},m.mode,m.botConfig,m.botMode)
  else
   send(p,"reject",{reason="This match cannot be reset."})
  end
 elseif kind=="claimDraw" then claimDraw(p,data)
 elseif kind=="move" then requestMove(p,data)
 elseif kind=="legal" then
  local id=playerMatch[p.UserId]; local m=id and matches[id]; local e=m and Chess
  if m and e and not m.over and type(data)=="table" and type(data.from)=="string" and matchesRequest(m,data) then
   local side=m.sides[p.UserId]
   local piece=side and m.state.board[data.from]
   if piece and string.sub(piece,1,1)==side then
    local targets={}
    for _,move in ipairs(e.legalMoves(m.state,data.from,side)) do
     local claimable=e==Chess and side==m.state.turn and Chess.claimReason(m.state,move)~=nil
     local target=legalTarget(m,move); target.claimable=claimable
     table.insert(targets,target)
    end
    send(p,"legal",{from=data.from,moves=targets,matchId=m.id,revision=m.revision,requestId=data.requestId})
   end
  end
 elseif kind=="undo" then
  undo(p)
 elseif kind=="resign" then
  local id=playerMatch[p.UserId]; local m=id and matches[id]
  if m then
   local side=m.sides[p.UserId]
   if m.mode=="online" and not m.setup and not m.over and not hasMoved(m,side) then abortMatch(m,side)
   else finish(m,m.sides[p.UserId]=="w" and "b" or "w","Resignation") end
  end
 elseif kind=="abort" then
  local id=playerMatch[p.UserId]; local m=id and matches[id]
  if m and not m.over and m.mode=="online" and not m.setup then
   local side=m.sides[p.UserId]
   if not hasMoved(m,side) then
    abortMatch(m,side)
   end
  end
 -- Leaving a match (via the Leave button) is not a resignation: the leaver gets no
 -- result popup, they simply return to the menu. Opponents still see the outcome.
 elseif kind=="leave" or kind=="pageLeave" then
  local id=playerMatch[p.UserId]; local m=id and matches[id]
  if not m or (kind=="pageLeave" and (not data or data.matchId~=m.id)) then return end
  m.noResult=m.noResult or {}; m.noResult[p.UserId]=true
  if m.mode=="online" or m.mode=="guidedOnline" then
   if m.over then playerMatch[p.UserId]=nil; return end
   m.resultsSent[p.UserId]=true; playerMatch[p.UserId]=nil
   local winner; for _,other in ipairs(m.players) do if other~=p then winner=m.sides[other.UserId] end end
   finish(m,winner,"Opponent left")
  else
   m.over=true; m.botGeneration+=1; playerMatch[p.UserId]=nil; matches[id]=nil
  end
 elseif kind=="cancelQueue" then
  clearQueue(p,queue); queueControls[p.UserId]=nil
  for tid,offer in pairs(challengeOffers) do if offer.from==p then challengeOffers[tid]=nil; local t=Players:GetPlayerByUserId(tid); if t then send(t,"challengeDeclined",{}) end end end
  challengeOffers[p.UserId]=nil
  send(p,"queueCancelled",{})
 elseif kind=="rematch" then
  local id=lastMatchId[p.UserId]; local m=id and matches[id]
  if not m or not m.over then return end
  if m.mode=="bot" then
   if not playerMatch[p.UserId] then newMatch({p},"bot",m.botConfig,m.botMode) end
  elseif m.mode=="online" or m.mode=="guidedOnline" then
   if playerMatch[p.UserId] then return end
   local opp; for _,other in ipairs(m.players) do if other~=p then opp=other end end
   if not (opp and opp.Parent and not playerMatch[opp.UserId]) then send(p,"rematchDeclined",{}); return end
   m.rematchOffers=m.rematchOffers or {}
   if m.rematchOffers[opp.UserId] then
    m.rematchOffers=nil; newMatch({opp,p},m.mode,m.rematchControl or {baseSeconds=180,increment=0})
   else
    m.rematchOffers[p.UserId]=true; send(opp,"rematchOffer",{name=p.DisplayName or p.Name})
   end
  end
 elseif kind=="rematchRespond" then
  local id=lastMatchId[p.UserId]; local m=id and matches[id]
  if not m or not m.over or (m.mode~="online" and m.mode~="guidedOnline") then return end
  if m.mode=="online" or m.mode=="guidedOnline" then
   local opp; for _,other in ipairs(m.players) do if other~=p then opp=other end end
   if data and data.accept then
    if not (opp and opp.Parent and not playerMatch[opp.UserId] and not playerMatch[p.UserId]) then return end
    if not (m.rematchOffers and m.rematchOffers[opp.UserId]) then return end
    m.rematchOffers=nil; newMatch({opp,p},m.mode,m.rematchControl or {baseSeconds=180,increment=0})
   else
    if opp then send(opp,"rematchDeclined",{}) end
   end
  end
 elseif kind=="rematchCancel" then
  local id=lastMatchId[p.UserId]; local m=id and matches[id]
  if m and m.over then
   m.rematchOffers=nil
   for _,other in ipairs(m.players) do
    if other~=p and other.Parent and not playerMatch[other.UserId] then send(other,"rematchDeclined",{}) end
   end
  end
 end
end)
Players.PlayerAdded:Connect(function(p) task.spawn(function() send(p,"profile",profileView(p)) end) end)
Players.PlayerRemoving:Connect(function(p)
 leaveInvite(p)
 clearQueue(p,queue); queueControls[p.UserId]=nil
 for tid,offer in pairs(challengeOffers) do if offer.from==p then challengeOffers[tid]=nil; local t=Players:GetPlayerByUserId(tid); if t then send(t,"challengeDeclined",{}) end end end
 challengeOffers[p.UserId]=nil
 local id=playerMatch[p.UserId]; local m=id and matches[id]
 if m and not m.over and (m.mode=="online" or m.mode=="guidedOnline") then
  local winner; for _,other in ipairs(m.players) do if other~=p then winner=m.sides[other.UserId] end end; finish(m,winner,"Opponent disconnected")
 elseif m and m.mode=="bot" then
  m.over=true; m.botGeneration+=1; playerMatch[p.UserId]=nil; matches[id]=nil
 end
 saveProfile(p); profileCache[tostring(p.UserId)]=nil
end)
-- Enforce timeouts and expire abandoned challenge links.
task.spawn(function()
 while true do
  task.wait(1)
  local now=workspace:GetServerTimeNow()
  for _,room in pairs(inviteRooms) do
   if now>=room.expires then closeInvite(room,"This challenge link expired.") end
  end
  for _,m in pairs(matches) do
   if not m.over and m.clocks and m.turnStarted then
    local side=m.state.turn
    if m.firstDeadline and now>=m.firstDeadline then
     abortMatch(m,side)
     continue
    end
    if m.clocks[side] and math.max(0,now-m.turnStarted)>=m.clocks[side] then
     finish(m,side=="w" and "b" or "w","Timeout")
    end
   end
  end
 end
end)
