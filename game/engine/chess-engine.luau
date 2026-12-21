-- Exalted Chess search. Live bot difficulty controls effort and how consistently it finds strong moves.
local Bot={}
local MATE=100000
local values={P=100,N=310,B=330,R=500,Q=900,K=20000}
local levels={200,400,600,800,1000,1200,1400,1600,1800,2000,2200,2400,2600,2800,3000}
Bot.ratings=levels
Bot.limits={timeMs=220,depth=7,nodes=24000}
local files="abcdefgh"
-- Piece-square tables (midgame, centipawns) listed rank 8 down to rank 1. They
-- drive piece activity and king safety preferences: knights toward the center,
-- pawns advancing, rooks on files, kings sheltered behind pawns.
local pst={
P={0,0,0,0,0,0,0,0,50,50,50,50,50,50,50,50,10,10,20,30,30,20,10,10,5,5,10,25,25,10,5,5,0,0,0,20,20,0,0,0,5,-5,-10,0,0,-10,-5,5,5,10,10,-20,-20,10,10,5,0,0,0,0,0,0,0,0},
N={-50,-40,-30,-30,-30,-30,-40,-50,-40,-20,0,0,0,0,-20,-40,-30,0,10,15,15,10,0,-30,-30,5,15,20,20,15,5,-30,-30,0,15,20,20,15,0,-30,-30,5,10,15,15,10,5,-30,-40,-20,0,5,5,0,-20,-40,-50,-40,-30,-30,-30,-30,-40,-50},
B={-20,-10,-10,-10,-10,-10,-10,-20,-10,0,0,0,0,0,0,-10,-10,0,5,10,10,5,0,-10,-10,5,5,10,10,5,5,-10,-10,0,10,10,10,10,0,-10,-10,10,10,10,10,10,10,-10,-10,5,0,0,0,0,5,-10,-20,-10,-10,-10,-10,-10,-10,-20},
R={0,0,0,0,0,0,0,0,5,10,10,10,10,10,10,5,-5,0,0,0,0,0,0,-5,-5,0,0,0,0,0,0,-5,-5,0,0,0,0,0,0,-5,-5,0,0,0,0,0,0,-5,-5,0,0,0,0,0,0,-5,0,0,0,5,5,0,0,0},
Q={-20,-10,-10,-5,-5,-10,-10,-20,-10,0,0,0,0,0,0,-10,-10,0,5,5,5,5,0,-10,-5,0,5,5,5,5,0,-5,0,0,5,5,5,5,0,-5,-10,5,5,5,5,5,0,-10,-10,0,5,0,0,0,0,-10,-20,-10,-10,-5,-5,-10,-10,-20},
K={-30,-40,-40,-50,-50,-40,-40,-30,-30,-40,-40,-50,-50,-40,-40,-30,-30,-40,-40,-50,-50,-40,-40,-30,-30,-40,-40,-50,-50,-40,-40,-30,-20,-30,-30,-40,-40,-30,-30,-20,-10,-20,-20,-20,-20,-20,-20,-10,20,20,0,0,0,0,20,20,20,30,10,0,0,10,30,20},
}
local passedW={0,0,10,20,35,60,100,0}
local passedB={0,100,60,35,20,10,0,0}
-- These coordinates and piece-square values are fixed across every search.
local coordinates={}
local squareValues={}
for x=1,8 do
 for y=1,8 do
  local square=string.sub(files,x,x)..y
  coordinates[square]={x,y}
  local entries={}
  for kind,t in pairs(pst) do
   entries["w"..kind]=values[kind]+t[(8-y)*8+x]
   entries["b"..kind]=-(values[kind]+t[(y-1)*8+x])
  end
  squareValues[square]=entries
 end
end
-- Material plus positional terms from the perspective of the side to move:
-- piece activity (PST), doubled/isolated/passed pawns, bishop pair, rooks on
-- open files, and a pawn shield around the king.
local function evaluate(state)
 local score=0
 local phase=0
 local kingEndgame=0
 local pw={}; local pb={}; local rw={}; local rb={}
 local bishopsW=0; local bishopsB=0
 local kw; local kb
 for s,p in pairs(state.board) do
  local color=string.sub(p,1,1); local kind=string.sub(p,2,2)
  local point=coordinates[s]
  local x,y=point[1],point[2]
  local v=squareValues[s][p]
  if kind=="N" or kind=="B" then phase+=1
  elseif kind=="R" then phase+=2
  elseif kind=="Q" then phase+=4
  elseif kind=="K" then
   local center=24-7*(math.abs(x-4.5)+math.abs(y-4.5))
   kingEndgame+=(color=="w" and 1 or -1)*(center+values.K)-v
  end
  score+=v
  if kind=="P" then table.insert((color=="w") and pw or pb,point)
  elseif kind=="R" then table.insert((color=="w") and rw or rb,point)
  elseif kind=="B" then if color=="w" then bishopsW+=1 else bishopsB+=1 end
  elseif kind=="K" then if color=="w" then kw=point else kb=point end end
 end
 local late=1-math.min(phase,24)/24
 score+=kingEndgame*late
 local fileW={}; local fileB={}
 for _,pp in ipairs(pw) do fileW[pp[1]]=(fileW[pp[1]] or 0)+1 end
 for _,pp in ipairs(pb) do fileB[pp[1]]=(fileB[pp[1]] or 0)+1 end
 for x=1,8 do
  local w=fileW[x] or 0; local b=fileB[x] or 0
  if w>1 then score-=12*(w-1) end
  if b>1 then score+=12*(b-1) end
  local wl=(x>1 and (fileW[x-1] or 0)) or 0; local wr=(x<8 and (fileW[x+1] or 0)) or 0
  if w>0 and wl==0 and wr==0 then score-=15 end
  local bl=(x>1 and (fileB[x-1] or 0)) or 0; local br=(x<8 and (fileB[x+1] or 0)) or 0
  if b>0 and bl==0 and br==0 then score+=15 end
 end
 if bishopsW>=2 then score+=30 end
 if bishopsB>=2 then score-=30 end
 for _,pp in ipairs(pw) do
  local x,y=pp[1],pp[2]; local passed=true
  for _,q in ipairs(pb) do if math.abs(q[1]-x)<=1 and q[2]>y then passed=false; break end end
  if passed then score+=passedW[y] end
 end
 for _,pp in ipairs(pb) do
  local x,y=pp[1],pp[2]; local passed=true
  for _,q in ipairs(pw) do if math.abs(q[1]-x)<=1 and q[2]<y then passed=false; break end end
  if passed then score-=passedB[y] end
 end
 for _,pp in ipairs(rw) do
  local x=pp[1]
  if (fileB[x] or 0)==0 then score+=((fileW[x] or 0)==0) and 15 or 7 end
 end
 for _,pp in ipairs(rb) do
  local x=pp[1]
  if (fileW[x] or 0)==0 then score-=((fileB[x] or 0)==0) and 15 or 7 end
 end
 if kw then
  local shield=0
  for _,pp in ipairs(pw) do if math.abs(pp[1]-kw[1])<=1 and math.abs(pp[2]-kw[2])<=1 then shield+=1 end end
  score+=math.min(shield,3)*10*(1-late)
 end
 if kb then
  local shield=0
  for _,pp in ipairs(pb) do if math.abs(pp[1]-kb[1])<=1 and math.abs(pp[2]-kb[2])<=1 then shield+=1 end end
  score-=math.min(shield,3)*10*(1-late)
 end
 return (state.turn=="w") and score or -score
end
local function moveId(move)
 return move.from..":"..move.to..":"..(move.promotion or "")
end

local function orderMoves(state,moves,hint,search,ply)
 if #moves<2 then
  local move=moves[1]
  if move and not move.searchId then move.searchId=moveId(move) end
  return
 end
 local killers=search.killers[ply]
 for _,move in ipairs(moves) do
  local victim=state.board[move.to]
  local attacker=state.board[move.from]
  local value=0
  local id=move.searchId or moveId(move)
  if id==hint then
   value=200000
  elseif victim or move.promotion or move.special=="enpassant" then
   local capture=victim and values[string.sub(victim,2,2)] or (move.special=="enpassant" and 100 or 0)
   value=30000+capture*8+(values[move.promotion] or 0)*4-values[string.sub(attacker,2,2)]
  elseif id==killers then
   value=20000
  else
   value=search.history[id] or 0
  end
  move.searchId=id
  move.searchOrder=value
 end
 table.sort(moves,function(a,b)
  if a.searchOrder~=b.searchOrder then return a.searchOrder>b.searchOrder end
  return a.searchId<b.searchId
 end)
end

local function admitNode(search)
 search.nodes+=1
 if search.nodes>search.maxNodes or search.clock()>=search.deadline then return false end
 if search.checkpoint and search.nodes%64==0 and search.clock()-search.lastYield>=.010 then
  if not search.checkpoint() then search.cancelled=true; return false end
  search.lastYield=search.clock()
  return search.lastYield<search.deadline
 end
 return true
end

local function repetitions(search,key)
 return (search.rootPositions[key] or 0)+(search.path[key] or 0)
end

local function standardVisit(engine,state,depth,alpha,beta,search,ply,qPly,key)
 if not admitNode(search) then return nil end
 local count=repetitions(search,key)
 -- An exact cached score already established that the position is not terminal.
 -- Only reuse it in the same full/reduced search mode and without draw history.
 local entry=depth>0 and search.table[key] or nil
 if entry and state.halfmove==0 and count<3 and entry.depth>=depth and entry.score
   and (entry.flag=="exact" or (entry.flag=="lower" and entry.score>=beta)
    or (entry.flag=="upper" and entry.score<=alpha)) then return entry.score end
 local inCheck=engine.inCheck(state,state.turn)
 local quietLeaf=depth<=0 and not inCheck
 local moves
 if not quietLeaf then
  moves=engine.allLegal(state)
  if #moves==0 then return inCheck and -MATE+ply or 0 end
 end
 if count>=5 or state.halfmove>=150 or engine.insufficientMaterial(state) then return 0 end
 if depth<=0 and inCheck and qPly>=12 then return nil end

 local originalAlpha,originalBeta=alpha,beta
 local best=(count>=3 or state.halfmove>=100) and 0 or -math.huge
 if quietLeaf then
  best=math.max(best,evaluate(state))
  -- A cutoff needs only one legal move to rule out stalemate.
  if best>=beta or qPly>=8 then return engine.hasLegal(state) and best or 0 end
  moves=engine.tacticalMoves(state)
  if #moves==0 and not engine.hasLegal(state) then return 0 end
 end
 if best>=beta then return best end
 alpha=math.max(alpha,best)

 orderMoves(state,moves,entry and entry.move,search,ply)

 local bestMove
 for moveIndex,move in ipairs(moves) do
  local child=engine.searchApply(state,move)
  local childKey=engine.positionKey(child)
  search.path[childKey]=(search.path[childKey] or 0)+1
  local reply
  if bestMove and depth>=3 and alpha+1<beta then
   -- Only elite Teacher uses late-move reductions. Never reduce a capture,
   -- pawn move, check, evasion, castle, killer, or a potential draw claim.
   -- A move that could improve alpha always gets its full-depth search.
   local reduce=search.lateQuiet and depth>=4 and moveIndex>=5 and not inCheck
    and math.abs(alpha)<500 and state.halfmove<94 and repetitions(search,childKey)<3
    and not move.special and not move.promotion and not state.board[move.to]
    and state.board[move.from]:sub(2,2)~="P" and move.searchId~=search.killers[ply]
    and not engine.inCheck(child,child.turn)
   if reduce then reply=standardVisit(engine,child,depth-2,-alpha-1,-alpha,search,ply+1,0,childKey) end
   if not reduce or (reply~=nil and -reply>alpha) then
    reply=standardVisit(engine,child,depth-1,-alpha-1,-alpha,search,ply+1,0,childKey)
    if reply~=nil and -reply>alpha and -reply<beta then
     reply=standardVisit(engine,child,depth-1,-beta,-alpha,search,ply+1,0,childKey)
    end
   end
  else
   reply=standardVisit(engine,child,depth-1,-beta,-alpha,search,ply+1,depth<=0 and qPly+1 or 0,childKey)
  end
  local prospectiveClaim=repetitions(search,childKey)>=3 or child.halfmove>=100
  local children=search.path[childKey]-1
  search.path[childKey]=children>0 and children or nil
  if reply==nil then return nil end
  local score=-reply
  if prospectiveClaim then score=math.max(0,score) end
  if score>best then best,bestMove=score,move.searchId end
  if score>alpha then alpha=score end
  if alpha>=beta then
   if depth>0 and not state.board[move.to] and not move.promotion and move.special~="enpassant" then
    search.killers[ply]=move.searchId
    search.history[move.searchId]=math.min(19000,(search.history[move.searchId] or 0)+depth*depth)
   end
   break
  end
 end
 if depth>0 and bestMove and (entry or search.entries<search.tableLimit) and (not entry or entry.depth<=depth) then
  if not entry then search.entries+=1 end
  local score
  if state.halfmove==0 and math.abs(best)<MATE-1000 then score=best end
  search.table[key]={depth=depth,move=bestMove,score=score,
   flag=best<=originalAlpha and "upper" or (best>=originalBeta and "lower" or "exact")}
 end
 return best
end

-- Gameplay budgets grow independently of the fixed analysis and puzzle callers.
-- Sight weights the immediate impression, spread controls variation, loss caps
-- concessions, and localFocus favors salient recaptures and nearby action.
local profiles={
 [200]={depth=1,timeMs=55,nodes=1400,sight=.94,spread=115,loss=1800,localFocus=90},
 [400]={depth=1,timeMs=75,nodes=2300,sight=.72,spread=85,loss=1350,localFocus=65},
 [600]={depth=2,timeMs=105,nodes=3500,sight=.45,spread=65,loss=850,localFocus=47},
 [800]={depth=2,timeMs=135,nodes=5000,sight=.28,spread=50,loss=520,localFocus=33},
 [1000]={depth=3,timeMs=155,nodes=6500,sight=.16,spread=38,loss=360,localFocus=24},
 [1200]={depth=3,timeMs=185,nodes=8500,sight=.09,spread=29,loss=250,localFocus=17},
 [1400]={depth=4,timeMs=215,nodes=11500,sight=.05,spread=22,loss=155,localFocus=10},
 [1600]={depth=4,timeMs=260,nodes=15500,sight=.02,spread=15,loss=90,localFocus=6},
 [1800]={depth=5,timeMs=420,nodes=27000},
 [2000]={depth=6,timeMs=465,nodes=33000},
 [2200]={depth=7,timeMs=500,nodes=42000},
 [2400]={depth=8,timeMs=690,nodes=62000,elite=true,tableLimit=8192},
 [2600]={depth=9,timeMs=900,nodes=86000,elite=true,tableLimit=12288},
 [2800]={depth=10,timeMs=1130,nodes=114000,elite=true,tableLimit=16384},
 [3000]={depth=11,timeMs=1400,nodes=150000,elite=true,tableLimit=24576},
 Max={depth=12,timeMs=1850,nodes=220000,tableLimit=16384}
}

function Bot.clampRating(rating)
 if rating=="Max" then return rating end
 return math.clamp(tonumber(rating) or 1000,200,3000)
end

local function perceivedMove(engine,state,move,score,profile,givesCheck,threatened)
 local child=engine.searchApply(state,move)
 local victim=state.board[move.to]
 local capture=victim and values[string.sub(victim,2,2)] or (move.special=="enpassant" and 100 or 0)
 local kind=string.sub(state.board[move.from],2,2)
 local perception=-evaluate(child)+capture*.22
 local focus=profile.localFocus or 0
 if state.lastMove and move.to==state.lastMove.to and capture>0 then perception+=focus end
 local danger=threatened[move.from]
 if danger then perception+=math.min(55,danger*.1)*(1-profile.sight*.55) end
 if givesCheck(move) then perception+=24+focus*.3 end
 if state.fullmove<=10 then
  if kind=="P" then perception+=focus*.32
  elseif kind=="Q" then perception+=focus*.12
  elseif move.special and string.sub(move.special,1,6)=="castle" then perception+=30*(1-profile.sight)
  elseif (kind=="N" or kind=="B") and string.sub(move.from,2,2)==(state.turn=="w" and "1" or "8") then
   perception+=27*(1-profile.sight)
  end
 elseif kind=="P" and (state.turn=="w" and move.to:sub(2)=="7" or state.turn=="b" and move.to:sub(2)=="2") then
  perception+=16+focus*.2
 end
 -- A visible checkmate can stand out without giving a beginner perfect sight.
 if score>=MATE-1 then perception+=25+650*(1-profile.sight)^2 end
 return perception
end

local function chooseGameplayCandidate(engine,state,candidates,bestScore,profile,random)
 if #candidates<2 then return nil end
 local givesCheck=engine.checkingMoveTester(state)
 local threatened={}
 for _,reply in ipairs(engine.allLegal(state,state.turn=="w" and "b" or "w")) do
  local victim=state.board[reply.to]
  if victim then threatened[reply.to]=values[string.sub(victim,2,2)] end
 end
 local strongest=math.clamp(bestScore,-1800,1800)
 local bestIdea=-math.huge
 local choices={}
 for _,candidate in ipairs(candidates) do
  local score=math.clamp(candidate.score,-1800,1800)
  local loss=math.abs(bestScore)<MATE-1000 and math.abs(candidate.score)<MATE-1000 and bestScore-candidate.score or strongest-score
  if loss<=profile.loss and (profile.sight>=.28 or bestScore<MATE-1000 or candidate.score==bestScore) then
   local visible=perceivedMove(engine,state,candidate.move,candidate.score,profile,givesCheck,threatened)
   local idea=score*(1-profile.sight)+visible*profile.sight
   local factor=loss<=35 and 1 or loss<=170 and (.45+profile.sight*.55) or math.max(.05,profile.sight)
   table.insert(choices,{candidate=candidate,idea=idea,factor=factor})
   bestIdea=math.max(bestIdea,idea)
  end
 end
 local total=0
 for _,choice in ipairs(choices) do
  total+=math.exp((choice.idea-bestIdea)/profile.spread)*choice.factor
  choice.limit=total
 end
 local roll=random()*total
 for _,choice in ipairs(choices) do
  if roll<choice.limit then return choice.candidate end
 end
end

function Bot.choose(engine,state,rating,options)
 options=options or {}
 local clock=options.clock or os.clock
 rating=Bot.clampRating(rating)
 local profile
 if rating=="Max" then profile=profiles.Max
 elseif options.gameplay then profile=profiles[math.floor((rating+100)/200)*200]
 end
 local elite=profile and profile.elite
 local effort=profile and 0 or math.clamp((rating-400)/2000,0,1)
 local limits=Bot.limits
 local maxDepth=math.floor(math.clamp(options.depth or (profile and profile.depth or 2+effort*(limits.depth-2)),1,12))
 local search={deadline=clock()+(options.timeMs or (profile and profile.timeMs or limits.timeMs))/1000,clock=clock,
  checkpoint=options.checkpoint,lastYield=clock(),maxNodes=options.nodes or (profile and profile.nodes or math.floor(3200+effort*(limits.nodes-3200))),
  nodes=0,entries=0,lateQuiet=elite and not options.lines,tableLimit=profile and profile.tableLimit or 4096,table={},history={},killers={},path={},
  rootPositions=state.positions or {}}
 local moves=options.rootMoves or engine.allLegal(state)
 if #moves==0 then return nil end
 if (engine.insufficientMaterial(state) or state.halfmove>=150
  or (search.rootPositions[engine.positionKey(state)] or 0)>=5) then return nil end

 orderMoves(state,moves,nil,search,0)
 local best=moves[1]
 local completed,completedScore=0,nil
 local candidates, tiedMoves
 local varyTies=profile and not profile.sight and not elite and rating~="Max"
 local function rootLine(move,score,depth)
  local line={move=move,score=score}
  if not options.variations then return line end
  line.pv={move}
  local position=engine.searchApply(state,move)
  for remaining=depth-1,1,-1 do
   local entry=search.table[engine.positionKey(position)]
   if not entry or entry.flag~="exact" or entry.depth~=remaining then break end
   local reply
   for _,legal in ipairs(engine.allLegal(position)) do
    if moveId(legal)==entry.move then reply=legal; break end
   end
   if not reply then break end
   table.insert(line.pv,reply)
   position=engine.searchApply(position,reply)
  end
  return line
 end
 for depth=1,maxDepth do
  orderMoves(state,moves,best.searchId,search,0)
  local iterationBest, iterationTies
  local alpha=-MATE
  local collect=(options.lines or (profile and profile.sight and #moves>1)) and {} or nil
  for _,move in ipairs(moves) do
   local score
   -- Search one point below alpha so an equal score is exact, rather than an upper bound.
   local margin=varyTies and 1 or 0
   local lower=collect and -MATE or math.max(-MATE,alpha-margin)
   local child=engine.searchApply(state,move)
   local key=engine.positionKey(child)
   search.path[key]=1
   local reply=standardVisit(engine,child,depth-1,-MATE,-lower,search,1,0,key)
   search.path[key]=nil
   if reply~=nil then score=-reply end
   if score==nil then
    if completed==0 and iterationBest then best=iterationBest end
    iterationBest=nil
    break
   end
   if collect then
    table.insert(collect,rootLine(move,score,depth))
   end
   if not iterationBest or score>alpha then
    alpha=score
    iterationBest=move
    if varyTies then iterationTies={{move=move,score=score}} end
   elseif varyTies and score==alpha then
    table.insert(iterationTies,{move=move,score=score})
   end
  end
  if not iterationBest then break end
  best=iterationBest
  completed,completedScore=depth,alpha
  candidates=collect
  tiedMoves=iterationTies
  if math.abs(alpha)>MATE-1000 then break end
 end
 if search.cancelled then return nil end
 if candidates and not options.lines then
  local picked=chooseGameplayCandidate(engine,state,candidates,completedScore,profile,options.random or math.random)
  if picked then best,completedScore=picked.move,picked.score end
 elseif not options.lines and tiedMoves and #tiedMoves>1 then
  local roll=(options.random or math.random)()
  local picked=tiedMoves[math.min(#tiedMoves,math.floor(roll*#tiedMoves)+1)]
  best,completedScore=picked.move,picked.score
 end
 -- The order key is private; preserve the move contract for all callers.
 return {from=best.from,to=best.to,promotion=best.promotion,special=best.special,rookFrom=best.rookFrom,rookTo=best.rookTo},
  {depth=completed,nodes=search.nodes,score=completedScore,perspective=state.turn,
   confidence=completed>0 and "completed-iteration" or "provisional",
   maxDepth=maxDepth,maxNodes=search.maxNodes,lines=options.lines and candidates or nil}
end
-- Every Learn continuation is available to either color. At lower strengths,
-- Teacher is more likely to leave familiar positions to its own limited search.
function Bot.teacherMove(engine,state,rating,book,options)
 options=options or {}
 rating=Bot.clampRating(rating)
 options=table.clone(options)
 options.gameplay=true
 local random=options.random or math.random
 local position=engine.positionKey(state)
 local elite=rating=="Max" or rating>=2400
 -- The Learn book includes instructional branches. Elite Teacher can use
 -- only independently checked moves from a separate allowlist.
 local library=elite and options.verifiedBook or (not elite and book or nil)
 local moves=library and library[position]
 local familiarity=elite and 1 or math.clamp((rating-200)/1800,0,1)
 if moves and state.halfmove<100 and ((state.positions or {})[position] or 0)<3
  and (elite or random()<.23+.77*familiarity) then
  local matching={}
  for _,move in ipairs(engine.allLegal(state)) do
   if table.find(moves,move.from..move.to..(move.promotion or "")) then table.insert(matching,move) end
  end
  if #matching>0 then
   local pick=elite and 1 or math.min(#matching,1+math.floor(random()*#matching))
   if elite then table.sort(matching,function(a,b) return moveId(a)<moveId(b) end) end
   return matching[pick],{depth=0,book=true,verifiedBook=elite or nil}
  end
 end
 return Bot.choose(engine,state,rating,options)
end

-- Position analysis is read-only and uses the same scoring as bot play.
Bot.evaluatePosition=evaluate

local function analysisScore(state,score,depth)
 if not score then return nil end
 local sign=state.turn=="w" and 1 or -1
 if math.abs(score)>MATE-1000 then
  return {kind="mate",side=score*sign>0 and "w" or "b",moves=math.ceil((MATE-math.abs(score))/2),depth=depth}
 end
 return {kind="cp",value=score*sign,depth=depth}
end

local materialValue={P=100,N=320,B=330,R=500,Q=900}
local function material(state,side)
 local total=0
 for _,piece in pairs(state.board) do
  local worth=materialValue[string.sub(piece,2,2)] or 0
  total+=string.sub(piece,1,1)==side and worth or -worth
 end
 return total
end

local function mateInOne(engine,state)
 if state.halfmove>=150 or engine.insufficientMaterial(state) or
    ((state.positions or {})[engine.positionKey(state)] or 0)>=5 then return nil end
 local givesCheck=engine.checkingMoveTester(state)
 for _,move in ipairs(engine.allLegal(state)) do
  if givesCheck(move) and not engine.hasLegal(engine.searchApply(state,move)) then return move end
 end
end

-- Practical difficulty is separate from the objective score. This conservative
-- verifier runs only on eligible Game Review moves, never in the live clock path.
function Bot.trickyMove(engine,state,played,best)
 if not played or not best then return nil end
 if engine.inCheck(state,state.turn) or state.halfmove>=95 or state.fullmove<4 then return nil end
 local legal=engine.allLegal(state)
 local choice,optimal
 for _,m in ipairs(legal) do
  if moveId(m)==moveId(played) then choice=m end
  if moveId(m)==moveId(best) then optimal=m end
 end
 if not choice or not optimal or choice==optimal or choice.promotion then return nil end
 local last=state.lastMove
 if last and choice.to==last.to and state.board[choice.to] then return nil end
 local mover=state.turn
 local materialBefore=material(state,mover)
 local checks=engine.checkingMoveTester(state)
 local function threats(move,comparingBest)
  local position=engine.apply(state,move)
  local replies=engine.allLegal(position)
  local pass=table.clone(position)
  pass.turn=mover; pass.ep=nil
  local result={position=position,replies=replies,targets={},accept={}}
  -- A pass is an inspection of the proposed threat, not a legal game move.
  -- When already checking, prove tactical forks/sacrifices instead.
  if not checks(move) or comparingBest then result.mate=mateInOne(engine,pass)~=nil end
  for _,followup in ipairs(engine.legalMoves(pass,move.to)) do
   local victim=pass.board[followup.to]
   if victim and (materialValue[victim:sub(2,2)] or 0)>=300 then
    result.targets[followup.to]=victim
   end
  end
  local oldTargets={}
  for _,option in ipairs(engine.legalMoves(state,move.from)) do
   if state.board[option.to] then oldTargets[option.to]=true end
  end
  local targetCount,newTarget=0,false
  for square in pairs(result.targets) do
   targetCount+=1
   if not oldTargets[square] then newTarget=true end
  end
  result.fork=targetCount>=2 and newTarget or targetCount>=1 and checks(move)
  for _,reply in ipairs(replies) do
   if reply.to==move.to and material(engine.searchApply(position,reply),mover)<=materialBefore-240 then
    result.accept[moveId(reply)]=true
   end
  end
  result.sacrifice=next(result.accept)~=nil
  return result
 end
 local trap=threats(choice)
 local count=#trap.replies
 if count<3 or count>42 or engine.claimReason(trap.position) or not (trap.mate or trap.fork or trap.sacrifice) then return nil end
 local alternative=threats(optimal,true)
 if trap.mate and not alternative.mate then
  local safe=0
  local refutation
  for _,reply in ipairs(trap.replies) do
   local continuation=engine.apply(trap.position,reply)
   local winning=not engine.claimReason(trap.position,reply) and mateInOne(engine,continuation)
   if winning then refutation=refutation or winning else safe+=1 end
   if safe>2 then break end
  end
  if safe>=1 and safe<=2 and safe/count<=.4 and count-safe>=2 then
   return {kind="mate",adequate=safe,total=count,punish=refutation}
  end
 end
 local fork=trap.fork and not alternative.fork
 local sacrifice=trap.sacrifice and not alternative.sacrifice
 if not (fork or sacrifice) then return nil end
 -- Match root search budgets for every defense. Incomplete comparisons are
 -- not evidence of difficulty. Defender-relative scores must not be flipped.
 local _,details=Bot.choose(engine,trap.position,1000,{lines=true,rootMoves=trap.replies,depth=4,nodes=26000,timeMs=340})
 if not details or details.depth<3 or not details.lines or #details.lines~=count
  or math.abs(details.score)>430 then return nil end
 local safe=0
 local forkProof,sacProof
 local harsh=0
 for _,entry in ipairs(details.lines) do
  local gap=details.score-entry.score
  if gap<=55 then safe+=1 end
  if gap>=170 then
   harsh+=1
   if sacrifice and trap.accept[moveId(entry.move)] then sacProof=entry.move end
   if fork then
    local continuation=engine.searchApply(trap.position,entry.move)
    for _,capture in ipairs(engine.legalMoves(continuation,choice.to)) do
     if trap.targets[capture.to] and continuation.board[capture.to]==trap.targets[capture.to] then
      local won=engine.searchApply(continuation,capture)
      local net=material(won,mover)
      -- A capture immediately lost to a recapture does not prove the fork.
      for _,answer in ipairs(engine.tacticalMoves(won)) do
       if answer.to==capture.to then net=math.min(net,material(engine.searchApply(won,answer),mover)) end
      end
      if net>=materialBefore+240 then forkProof=capture; break end
     end
    end
   end
  end
 end
 if safe<1 or safe>2 or safe/count>.4 or harsh<2 then return nil end
 if forkProof then return {kind="fork",adequate=safe,total=count,punish=forkProof} end
 if sacProof then return {kind="sacrifice",adequate=safe,total=count,temptation=sacProof} end
end

local function reviewRoot(engine,state,deep,practice,live,refine,legal)
 local options={lines=true,rootMoves=legal}
 if refine then
  options.depth=8; options.nodes=105000; options.timeMs=1150
 elseif deep and not practice then
  -- Both Hint and live grading use this deterministic, worker-only search.
  options.depth=6; options.nodes=22000; options.clock=function() return 0 end
 elseif deep then
  options.depth=6; options.nodes=55000; options.timeMs=650
 else
  options.depth=3; options.nodes=4500; options.timeMs=65
 end
 options.variations=deep and not live
 return Bot.choose(engine,state,1000,options)
end

function Bot.reviewHint(engine,state)
 local mate=mateInOne(engine,state)
 if mate then return mate end
 local best,details=reviewRoot(engine,state,true,false,true,false)
 if details and details.depth>0 then return best end
end

function Bot.reviewMove(engine,state,played,deep,classification,tacticalGrade,practice,live,refine)
 local legal=engine.allLegal(state)
 if #legal<2 then
  if #legal==1 and legal[1].from==played.from and legal[1].to==played.to and legal[1].promotion==played.promotion then
   if classification and engine.status(engine.apply(state,legal[1]))=="checkmate" then
    local score={kind="mate",side=state.turn,moves=1}
    return {best=legal[1],bestScore=score,playedScore=score,onlyLegal=true}
   end
   local _,details=Bot.choose(engine,state,1000,{timeMs=40,depth=3,nodes=3500})
   local score=details and analysisScore(state,details.score,details.depth)
   if classification and not score then score=analysisScore(state,evaluate(state),0) end
   return {best=legal[1],bestScore=score,playedScore=score,forced=true}
  end
  return nil
 end
 local candidate
 for _,move in ipairs(legal) do
  if move.from==played.from and move.to==played.to and move.promotion==played.promotion then candidate=move; break end
 end
 if not candidate then return nil end
 local checks=engine.checkingMoveTester(state)
 local mating={}
 local playedMates=false
 for _,move in ipairs(legal) do
  if checks(move) and not engine.hasLegal(engine.searchApply(state,move)) then
   table.insert(mating,move)
   if move==candidate then playedMates=true end
  end
 end
 local losingReply
 local safer
 if classification and not playedMates then
  local child=engine.apply(state,candidate)
  losingReply=mateInOne(engine,child)
  if losingReply then
   local actual={kind="mate",side=child.turn,moves=1}
   for _,alternative in ipairs(legal) do
    if alternative~=candidate and not mateInOne(engine,engine.apply(state,alternative)) then
     safer=alternative
     break
    end
   end
   if not safer then
    return {best=candidate,bestScore=actual,playedScore=actual,unavoidableMate=true,mateReply=losingReply}
   end
  end
 end
 if #mating>0 then
  local score={kind="mate",side=state.turn,moves=1}
  if playedMates then return {best=candidate,bestScore=score,playedScore=score} end
  local child=engine.apply(state,candidate)
  local playedScore=losingReply and {kind="mate",side=child.turn,moves=1} or Bot.analyze(engine,child,false)
  if classification and not playedScore then playedScore=analysisScore(child,evaluate(child),0) end
  return {best=mating[1],bestScore=score,playedScore=playedScore,skill="mate",alternatives=mating,
   mateReply=losingReply,avoidableMate=safer~=nil,missedMate=true,
   explanation="A legal checkmate was available in one move."}
 end
 local best,details=reviewRoot(engine,state,deep,practice,live,refine,legal)
 local shortlisted=false
 -- A broad, full-window pass often stops before a quiet tactical reply.
 -- Re-search the played move and the most promising alternatives *together*
 -- at the same completed depth. Never compare a deep candidate to a
 -- shallow best score or treat an unfinished iteration as evidence.
 if refine and classification and not practice and not live and details and details.depth<5 and details.lines then
  local ordered=table.clone(details.lines)
  table.sort(ordered,function(a,b)
   return a.score>b.score or (a.score==b.score and moveId(a.move)<moveId(b.move))
  end)
  local roots={candidate}
  for _,line in ipairs(ordered) do
   if moveId(line.move)~=moveId(candidate) then table.insert(roots,line.move) end
   if #roots>=4 then break end
  end
  if #roots<#legal then
   local found,checked=Bot.choose(engine,state,1000,{lines=true,variations=true,rootMoves=roots,depth=8,nodes=96000,timeMs=1550})
   if found and checked and checked.lines and checked.depth>=3 and checked.depth>details.depth then
    checked.nodes+=details.nodes
    best,details=found,checked
    shortlisted=true
   end
  end
 end
 if not details or not details.lines then
  if not classification then return practice and not deep and {uncertain=true} or nil end
  details={depth=0,lines={},score=-MATE}
  for _,move in ipairs(legal) do
   local child=engine.apply(state,move)
   local status=engine.status(child)
   local score=(status=="draw" or status=="stalemate") and 0 or -evaluate(child)
   table.insert(details.lines,{move=move,score=score})
   if score>details.score then best=move; details.score=score end
  end
 elseif not classification and not (practice and deep) and details.depth<2 and math.abs(details.score)<MATE-1000 then
  return practice and {uncertain=not deep} or nil
 end
 if losingReply and safer then
  local safeMoves={safer}
  if practice then
   safeMoves={}
   for _,alternative in ipairs(legal) do
    if alternative~=candidate and not mateInOne(engine,engine.apply(state,alternative)) then table.insert(safeMoves,alternative) end
   end
  end
  local actual={kind="mate",side=state.turn=="w" and "b" or "w",moves=1}
  local bestScore=analysisScore(state,details.score,details.depth)
  if mateInOne(engine,engine.apply(state,best)) then
   best=safer
   local safeState=engine.apply(state,safer)
   bestScore=Bot.analyze(engine,safeState,false) or analysisScore(safeState,evaluate(safeState),0)
  end
  return {best=best,bestScore=bestScore,playedScore=actual,avoidableMate=true,mateReply=losingReply}
 end
 local actual,second,bestLine,playedLine,ranked
 if deep and not live then ranked={} end
 for _,line in ipairs(details.lines) do
  local move=line.move
  if moveId(move)==moveId(played) then actual=line.score; playedLine=line.pv end
  if moveId(move)==moveId(best) then bestLine=line.pv
  else second=math.max(second or -MATE,line.score) end
  if ranked then
   table.insert(ranked,{move=move,score=analysisScore(state,line.score,details.depth),raw=line.score,
    pv=line.pv,bound=details.depth>0 and "exact" or nil})
  end
 end
 if ranked then table.sort(ranked,function(a,b)
  return a.raw>b.raw or (a.raw==b.raw and moveId(a.move)<moveId(b.move))
 end) end
 if actual==nil then return nil end
 local original=material(state,state.turn)
 local function exchange(position,square,depth)
  local balance=material(position,state.turn)
  if depth==0 then return balance end
  for _,capture in ipairs(engine.tacticalMoves(position)) do
   if capture.to==square and position.board[square] then
    local nextBalance=exchange(engine.apply(position,capture,false),square,depth-1)
    if position.turn==state.turn then balance=math.max(balance,nextBalance)
    else balance=math.min(balance,nextBalance) end
   end
  end
  return balance
 end
 local materialError
 if classification and details.depth>=2 and details.score-actual>=230 and actual<MATE-1000 then
  local function immediateLoss(move)
   local child=engine.apply(state,move,false)
   local balance=material(child,state.turn)
   local weakest,reply=balance,nil
   for _,capture in ipairs(engine.tacticalMoves(child)) do
    if child.board[capture.to] or capture.special=="enpassant" then
     local after=engine.apply(child,capture,false)
     local net=exchange(after,capture.to,4)
     if net<weakest then weakest,reply=net,capture end
    end
   end
   return weakest,reply
  end
  local loss,punishment=immediateLoss(candidate)
  -- A same-square exchange alone cannot prove the explanation when the
  -- full search points to another defense or an off-square forcing move.
  local defense=playedLine and playedLine[2]
  local response=playedLine and playedLine[3]
  if punishment and loss<=original-280 and
     (punishment.to==candidate.to or (details.depth>=4 and defense and moveId(defense)==moveId(punishment)
       and (not response or response.to==punishment.to))) then
   local alternative=immediateLoss(best)
   if alternative-loss>=280 then
    materialError={reply=punishment, points=original-loss}
   end
  end
 end
 local function knightChecks(position,square)
  local color=string.sub(position.board[square] or "",1,1)
  local king=color=="w" and "bK" or "wK"
  local x,y=string.byte(square,1),tonumber(string.sub(square,2))
  for address,piece in pairs(position.board) do
   if piece==king then
    local dx=math.abs(x-string.byte(address,1))
    local dy=math.abs(y-tonumber(string.sub(address,2)))
    return dx*dy==2
   end
  end
  return false
 end
 local function continuation(move)
  local child=engine.apply(state,move)
  local status=engine.status(child)
  if status=="checkmate" then return original,true,nil,child end
  if status=="stalemate" or status=="draw" then return material(child,state.turn),false,nil,child end
  local reply=Bot.choose(engine,child,1000,{timeMs=40,depth=3,nodes=3500})
  local after=reply and engine.apply(child,reply) or child
  local balance=material(after,state.turn)
  if practice and reply and (child.board[reply.to] or reply.special=="enpassant") then
   -- Require a legal capture sequence, including the opponent’s recapture.
   balance=exchange(after,reply.to,3)
  end
  return balance,false,reply,after
 end
 local skill,reply,threat,replyBoard,bestReply,bestFollow
 local tacticGain,playedTacticGain,playedTacticFollow
 local sacrificed,simpleWin,sacrificeReply=false,false,nil
 local playedGain,bestGain
 local uncertain=false
 local explanation,motif,alternatives,labels,avoid,follow
 local possibleSacrifice=classification and details.depth>=2 and actual>=-20 and details.score-actual<=80 and
  (materialValue[string.sub(state.board[played.from] or "",2,2)] or 0)>=280
 local enabledPin
 local castled=candidate.special=="castleK" or candidate.special=="castleQ"
 -- A quiet move can offer an *unmoved* piece. Verify this conservatively:
 -- accepting must cost a real piece in the immediate exchange, and a
 -- slider enabled by our move must then pin the capturer to its own king.
 -- The pinned line is searched, not inferred from geometry alone.
 local function pinsToKing(position,attacker,target)
  local piece=position.board[attacker]
  if not piece then return false end
  local x,y=string.byte(attacker,1),tonumber(string.sub(attacker,2))
  local tx,ty=string.byte(target,1),tonumber(string.sub(target,2))
  local dx,dy=tx-x,ty-y
  local diagonal=math.abs(dx)==math.abs(dy) and dx~=0
  local straight=(dx==0)~=(dy==0)
  local kind=string.sub(piece,2)
  if not ((diagonal and (kind=="B" or kind=="Q")) or (straight and (kind=="R" or kind=="Q"))) then return false end
  dx,dy=math.sign(dx),math.sign(dy)
  local enemy=piece:sub(1,1)=="w" and "bK" or "wK"
  x,y=x+dx,y+dy
  while x>=97 and x<=104 and y>=1 and y<=8 do
   local square=string.char(x)..tostring(y)
   if x==tx and y==ty then break end
   if position.board[square] then return false end
   x,y=x+dx,y+dy
  end
  x,y=tx+dx,ty+dy
  while x>=97 and x<=104 and y>=1 and y<=8 do
   local occupant=position.board[string.char(x)..tostring(y)]
   if occupant then return occupant==enemy end
   x,y=x+dx,y+dy
  end
  return false
 end
 if not live and (deep or practice or details.score-actual>=70) then
  local bestMaterial,mate,bestResponse,bestPosition=continuation(best)
  bestReply=bestResponse
  local playedMaterial,playedMate,response,after=continuation(candidate)
  playedGain=playedMaterial-original; bestGain=bestMaterial-original
  reply=response; replyBoard=after
  if mate and not playedMate then skill="mate"
  elseif not mate and bestMaterial-playedMaterial>=(practice and 100 or 250) then
   if original-playedMaterial>=(practice and 100 or 250) and bestMaterial>=original-50 and response then
    skill=engine.inCheck(state,state.turn) and "defense" or "safety"
    threat=response.to
    explanation="The opponent can win material with "..response.from.."–"..response.to.."."
   elseif bestMaterial-original>=(practice and 100 or 200) and bestPosition and state.board[best.to] then
    skill=practice and "tactics" or "loose"
    explanation="A profitable capture was available on "..best.to.."."
   end
  end
  if practice and actual< -MATE+1000 and details.score>= -MATE+1000 then
   local checked=engine.inCheck(state,state.turn)
   skill=checked and "defense" or "tactics"
   avoid=not checked
   explanation="The chosen move allows a forced mate. Another legal response avoids it."
  end
  if practice and not deep then
   uncertain=not skill and (details.score-actual>=35 or
    (response and engine.inCheck(after,after.turn)) or (bestResponse and engine.inCheck(bestPosition,bestPosition.turn)))
  end
  if deep and (practice or not classification) and (not skill or practice) and bestResponse and details.score-actual>=(practice and 35 or 100) then
   follow=function(position)
    if not position or engine.status(position)~="playing" and engine.status(position)~="check" then
     return position and material(position,state.turn)-original or 0
    end
    local move=Bot.choose(engine,position,1000,{timeMs=45,depth=3,nodes=4000})
    if not move then return material(position,state.turn)-original end
    return material(engine.apply(position,move),state.turn)-original,move
   end
   tacticGain,bestFollow=follow(bestPosition)
   playedTacticGain,playedTacticFollow=follow(after)
   if bestFollow and bestPosition.board[bestFollow.to] and tacticGain>=(practice and 150 or 250)
      and tacticGain-playedTacticGain>=(practice and 100 or 200) and tacticGain-bestGain>=(practice and 100 or 200) then
    if skill then labels={"tactics"} else skill="tactics" end
    if state.board[best.from]==state.turn.."N" and bestFollow.from==best.to and
       knightChecks(engine.apply(state,best,false),best.to) then motif="Knight fork" end
    if not explanation then explanation="The sequence wins material with "..bestFollow.from.."–"..bestFollow.to.." after the reply." end
   elseif practice and not skill and response and playedTacticFollow and details.score-actual>=65 then
    local defended=engine.apply(after,playedTacticFollow)
    if engine.status(defended)=="playing" or engine.status(defended)=="check" then
     local payoff=Bot.choose(engine,defended,1000,{timeMs=50,depth=3,nodes=4500})
     if payoff and defended.board[payoff.to] and material(engine.apply(defended,payoff),state.turn)<=original-150 and
        bestMaterial>=original-50 and details.score>=actual+65 then
      skill=engine.inCheck(after,after.turn) and "tactics" or "loose"
      if skill=="tactics" and after.board[response.to]==(state.turn=="w" and "bN" or "wN") and payoff.from==response.to and knightChecks(after,response.to) then motif="Knight fork" end
      threat=payoff.to
      avoid=true
      explanation="After "..response.from.."–"..response.to.." and "..playedTacticFollow.from.."–"..playedTacticFollow.to..
       ", the opponent can win material on "..payoff.to.."."
     end
    end
   end
  end
  if tacticalGrade and not playedTacticGain then
   local follow=after and after.turn==state.turn and Bot.choose(engine,after,1000,{timeMs=45,depth=3,nodes=4000})
   playedTacticFollow=follow
   playedTacticGain=follow and material(engine.apply(after,follow),state.turn)-original or playedGain
  end
  -- A near-best line with a favorable evaluation can justify giving up material.
  if practice and skill~="mate" and playedGain<0 and actual>=70 and details.score-actual<=25 then
   skill=nil
  end
  if practice and (not tacticGain or tacticGain-bestGain<100 or not bestFollow or not bestPosition.board[bestFollow.to]) then
   tacticGain=nil
   bestFollow=nil
  end
  if practice and deep and not classification and skill and skill~="mate" then
   alternatives={}
   for _,line in ipairs(details.lines) do
    if line.score>=details.score-30 and line.score> -MATE+1000 then
     local balance,_,_,nextPosition=continuation(line.move)
     if follow and skill=="tactics" and tacticGain then
      if follow(nextPosition)>=tacticGain-75 then table.insert(alternatives,line.move) end
     elseif balance>=bestMaterial-75 then
      table.insert(alternatives,line.move)
     end
    end
   end
   if #alternatives==0 then alternatives={best} end
  end
 end
 if possibleSacrifice then
  local child=engine.apply(state,candidate)
  for _,accept in ipairs(engine.tacticalMoves(child)) do
   if accept.to==candidate.to then
    local accepted=engine.apply(child,accept)
    if exchange(accepted,accept.to,3)<=original-280 then
     local _,proof=Bot.choose(engine,accepted,1000,{timeMs=120,depth=4,nodes=8500})
     if engine.status(accepted)=="draw" or proof and proof.depth>=2 and proof.score>=-20 then
      sacrificed=true
      sacrificeReply=accept
     else
      sacrificed=false
      break
     end
    end
   end
  end
 end
 if not sacrificed and classification and deep and not live and not practice and details.depth>=4
     and actual>=35 and details.score-actual<=50 and not state.board[candidate.to] then
  local child=engine.apply(state,candidate)
  local enabled=castled and ((candidate.special=="castleK" and "f" or "d")..candidate.to:sub(2)) or candidate.to
  local kind=string.sub(child.board[enabled] or "",2,2)
  if kind=="R" or kind=="B" or kind=="Q" then
   for _,accept in ipairs(engine.tacticalMoves(child)) do
    local offered=child.board[accept.to]
    if accept.to~=candidate.to and offered and (materialValue[offered:sub(2,2)] or 0)>=280
        and child.board[accept.from]==child.turn.."Q" then
     local accepted=engine.apply(child,accept)
     if exchange(accepted,accept.to,4)<=original-280 then
      for _,reply in ipairs(engine.legalMoves(accepted,enabled,state.turn)) do
       if not accepted.board[reply.to] then
        local pinned=engine.apply(accepted,reply,false)
        if pinsToKing(pinned,reply.to,accept.to) then
         local _,proof=Bot.choose(engine,accepted,1000,{rootMoves={reply},depth=4,nodes=10000,clock=function() return 0 end})
         if proof and proof.depth>=3 and proof.score>=math.max(75,actual+25) then
          sacrificed=true
          enabledPin={offer=accept,pin=reply}
          sacrificeReply=accept
          break
         end
        end
       end
      end
     end
    end
    if sacrificed then break end
   end
  end
 end
 if sacrificed then
   for _,line in ipairs(details.lines) do
    local alternative=line.move
    if line.score>=155 and moveId(alternative)~=moveId(candidate) then
     if continuation(alternative)>=original-75 then simpleWin=true; break end
    end
   end
 end
 local function scoreFor(move,score)
  if classification then
   local child=engine.apply(state,move,false)
   local status=engine.status(child)
   if status=="stalemate" or status=="draw" then return {kind="draw",terminal=true} end
  end
  return analysisScore(state,score,details.depth)
 end
 local strongEvidence
 if practice and deep and details.depth>=3 and details.score-actual<=55 and playedLine and #playedLine>=3 then
  local child=engine.apply(state,candidate,false)
  local replyMove,followMove=playedLine[2],playedLine[3]
  local response=engine.apply(child,replyMove,false)
  local followPosition=engine.apply(response,followMove,false)
  local followedCapture=response.board[followMove.to]
  local gain=followedCapture and exchange(followPosition,followMove.to,4)-original or 0
  local mover=state.board[candidate.from]
  if mover==state.turn.."N" and not state.board[candidate.to] and knightChecks(child,candidate.to) and
     followMove.from==candidate.to and gain>=280 then
   strongEvidence={skill="tactics",motif="Knight fork",forcing=true}
  elseif candidate.promotion and actual>=150 and (material(response,state.turn)-original)>=350 then
   strongEvidence={skill="pawn",motif="Safe promotion"}
  elseif mover==state.turn.."P" and followMove.from==candidate.to and followMove.promotion and
     exchange(followPosition,followMove.to,4)>=original+350 and actual>=180 then
   strongEvidence={skill="pawn",motif="Prepares a safe promotion"}
  elseif mover==state.turn.."R" and not state.board[candidate.to] and not followedCapture and
     string.sub(candidate.from,1,1)~=string.sub(candidate.to,1,1) and followMove.from==candidate.to and
     string.sub(followMove.to,1,1)==string.sub(candidate.to,1,1) and
     string.sub(followMove.to,2)==(state.turn=="w" and "7" or "2") and actual>=150 and
     exchange(followPosition,followMove.to,4)>=original-50 then
   local open=true
   local file=string.sub(candidate.to,1,1)
   for rank=1,8 do
    if string.sub(state.board[file..rank] or "",2,2)=="P" then open=false; break end
   end
   if open then strongEvidence={skill="planning",motif="Uses an open file to reach the seventh rank"} end
  elseif not state.board[candidate.to] and gain>=320 and engine.inCheck(child,child.turn) then
   strongEvidence={skill="tactics",motif="Forcing material win",forcing=true}
  elseif state.board[candidate.to] and replyMove.to==candidate.to and child.board[replyMove.to] and
     string.sub(mover,2,2)=="Q" and string.sub(state.board[candidate.to],2,2)=="Q" and actual>MATE-1000 then
   strongEvidence={skill="trades",motif="Winning queen exchange"}
  end
  if not strongEvidence and gain>=300 and not state.board[candidate.to] and
     material(response,state.turn)>=original-110 then
   strongEvidence={skill="tactics",motif="Sets up a material win",forcing=true}
  end
  if not strongEvidence and state.board[candidate.to] and replyMove.to==candidate.to and
     followMove.to==candidate.to and material(followPosition,state.turn)>=original+180 and
     exchange(followPosition,candidate.to,4)>=original+150 then
   strongEvidence={skill="trades",motif="Wins material after a recapture"}
  end
  if not strongEvidence and not state.board[candidate.to] and (materialValue[string.sub(mover,2,2)] or 0)>=320 and
     material(response,state.turn)>=original-50 then
   for _,line in ipairs(details.lines) do
    local alternativeReply=line.pv and line.pv[2]
    if line.score<=actual-180 and alternativeReply and alternativeReply.to==candidate.from then
     local alternative=engine.apply(state,line.move,false)
     if alternative.board[candidate.from]==mover and
        exchange(engine.apply(alternative,alternativeReply,false),candidate.from,4)<=original-280 then
      local kind=string.sub(mover,2,2)
      local home=state.turn=="w" and "1" or "8"
      local develops=state.fullmove<=10 and string.sub(candidate.from,2)==home and
       (kind=="N" or kind=="B") and engine.inCheck(child,child.turn)
      strongEvidence=develops and {skill="opening",motif="Develops with check to save an attacked piece"} or
       {skill="safety",motif="Saves a threatened piece"}
      break
     end
    end
   end
  end
 end
 return {best=best,bestScore=scoreFor(best,details.score), depth=details.depth, nodes=details.nodes,
  provisional=details.depth==0, scoreBound=details.depth>0 and "exact" or nil,
  perspective=state.turn, confidence=details.depth>0 and "completed-iteration" or "provisional",
  ranked=ranked,bestLine=bestLine,playedLine=playedLine,strongEvidence=strongEvidence,shortlisted=shortlisted,castled=castled,
  playedScore=scoreFor(candidate,actual), secondScore=analysisScore(state,second,details.depth),
  materialError=materialError,skill=skill,avoid=avoid,uncertain=uncertain,labels=labels,motif=motif,explanation=explanation,alternatives=alternatives,
  reply=reply,threat=threat,after=replyBoard and engine.public(replyBoard),bestReply=bestReply,
  playedGain=playedGain,bestGain=bestGain,tacticGain=tacticGain,playedTacticGain=playedTacticGain,playedTacticFollow=playedTacticFollow,bestFollow=bestFollow,brilliant=sacrificed,enabledPin=enabledPin,simpleWin=simpleWin,sacrificeReply=sacrificeReply}
end

function Bot.analyze(engine,state,refine)
 local status=engine.status(state)
 if status=="checkmate" then
  return {kind="mate",side=state.turn=="w" and "b" or "w",moves=0,terminal=true}
 end
 if status=="stalemate" or status=="draw" then return {kind="draw",terminal=true} end
 local budget=refine and {timeMs=700,depth=9,nodes=65000} or {timeMs=115,depth=4,nodes=8000}
 local _,details=Bot.choose(engine,state,1000,budget)
 return details and analysisScore(state,details.score,details.depth)
end
return Bot
