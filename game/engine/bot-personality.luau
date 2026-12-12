local Personality={}
local opponent={w="b",b="w"}
local value={P=100,N=320,B=330,R=500,Q=900,K=0}
local function kind(piece) return piece and piece:sub(2,2) end
local function key(move) return move.from..move.to..(move.promotion or "") end
local function xy(square) return square:byte(1)-96,tonumber(square:sub(2)) end
local function distance(a,b)
 local x,y=xy(a); local u,v=xy(b)
 return math.max(math.abs(x-u),math.abs(y-v))
end
local function sign(n) return n==0 and 0 or n>0 and 1 or -1 end
local function attacks(board,from,to)
 if from==to then return false end
 local piece=board[from]
 local t=kind(piece)
 local x,y=xy(from); local u,v=xy(to)
 local dx,dy=u-x,v-y
 local ax,ay=math.abs(dx),math.abs(dy)
 if t=="P" then return ax==1 and dy==(piece:sub(1,1)=="w" and 1 or -1) end
 if t=="N" then return ax*ay==2 end
 if t=="K" then return math.max(ax,ay)==1 end
 local straight=dx==0 or dy==0
 if not (straight and (t=="R" or t=="Q") or ax==ay and (t=="B" or t=="Q")) then return false end
 for i=1,math.max(ax,ay)-1 do
  if board[string.char(96+x+i*sign(dx))..tostring(y+i*sign(dy))] then return false end
 end
 return true
end
local function pressure(board,side,square)
 local count=0
 for source,piece in pairs(board) do
  if piece:sub(1,1)==side and attacks(board,source,square) then count+=1 end
 end
 return count
end
local function kingPressure(board,side,square)
 local cx,cy=xy(square)
 local count=pressure(board,side,square)*2
 for x=math.max(1,cx-1),math.min(8,cx+1) do
  for y=math.max(1,cy-1),math.min(8,cy+1) do
   if x~=cx or y~=cy then
    local target=string.char(96+x)..y
    if not board[target] or board[target]:sub(1,1)~=side then
     count+=pressure(board,side,target)
    end
   end
  end
 end
 return count
end
local function filePawns(board,file,side)
 local count=0
 for rank=1,8 do
  local piece=board[string.char(96+file)..rank]
  if kind(piece)=="P" and (not side or piece:sub(1,1)==side) then count+=1 end
 end
 return count
end
local function passed(board,square,side)
 local x,y=xy(square)
 for source,piece in pairs(board) do
  if piece==opponent[side].."P" then
   local u,v=xy(source)
   if math.abs(u-x)<=1 and (side=="w" and v>y or side=="b" and v<y) then return false end
  end
 end
 return true
end
local function positionFeatures(state)
 local side=state.turn
 local enemy=opponent[side]
 local result={side=side,enemy=enemy,total=0,nonPawns=0,closed=0,forcing=0,threats=0}
 for square,piece in pairs(state.board) do
  local t=kind(piece)
  local x,y=xy(square)
  if t=="K" then
   if piece:sub(1,1)==side then result.king=square else result.enemyKing=square end
  else
   result.total+=1
   if t~="P" then result.nonPawns+=1 end
  end
  if piece:sub(1,1)==side then
   if t=="P" and x>=3 and x<=6 and state.board[string.char(96+x)..(y+(side=="w" and 1 or -1))]==enemy.."P" then
    result.closed+=1
   elseif t~="K" and t~="P" and pressure(state.board,enemy,square)>0 then result.threats+=1 end
  elseif t=="Q" then result.queen=square end
 end
 result.exposed=kingPressure(state.board,side,result.enemyKing)
 result.danger=kingPressure(state.board,enemy,result.king)
 local kx,ky=xy(result.enemyKing)
 result.uncastled=kx>=4 and kx<=5 and ky==(side=="w" and 8 or 1)
 return result
end

local caps={timmy=420,joshua=520,samantha=355,samir=260,amara=170,diego=135,sadie=100,mateo=73,leila=47,
 jaquan=40,["zofia-kowalska"]=32,thiago=25,anahit=20,luna=10}
local styleReason={timmy="favorite knight or queen hunt",joshua="develop and castle",samantha="quiet double threat",
 samir="kingside coordination",amara="simplify and escort a passer",diego="initiative against the king",
 sadie="central pawn structure",mateo="active rook ending",leila="defuse the attack",
 jaquan="forcing move order",["zofia-kowalska"]="improve the least active piece",thiago="opposite-wing attack",
 anahit="minor-piece transition",luna="position-led plan"}
local function priorStyle(state,snapshots)
 local favorite,hunt,plan=nil,false,nil
 local turn=state.turn
 local start=math.max(1,#state.history-9)
 for i,move in ipairs(state.history) do
  if move.color==turn then
   if favorite==move.from or not favorite and snapshots[i] and snapshots[i].board[move.from]==turn.."N" then favorite=move.to end
   if i>=start and snapshots[i] and snapshots[i].board[move.from]==turn.."P" then plan=select(1,xy(move.to)) end
  else
   if favorite==move.to then favorite=nil end
   if i>=#state.history-5 and move.captured then hunt=true end
  end
 end
 return favorite,hunt,plan
end
local function mobility(board,from,side)
 local count=0
 for file=1,8 do
  for rank=1,8 do
   local square=string.char(96+file)..rank
   local piece=board[square]
   if (not piece or piece:sub(1,1)~=side) and attacks(board,from,square) then count+=1 end
  end
 end
 return count
end

local kingAttack={samir=true,diego=true,jaquan=true,thiago=true,luna=true}
local function style(engine,state,move,view,id,favorite,hunt,plan)
 local board=state.board
 local child=engine.searchApply(state,move)
 local nextBoard=child.board
 local t=kind(board[move.from]); local capture=kind(board[move.to])
 local x,y=xy(move.to); local _,fromY=xy(move.from)
 local side,enemy=view.side,view.enemy
 local advance=(y-fromY)*(side=="w" and 1 or -1)
 local home=side=="w" and 1 or 8
 local development=(t=="N" or t=="B") and fromY==home
 local center=x>=3 and x<=6
 local gives=(id=="diego" or id=="jaquan") and engine.inCheck(child,enemy)
 local castle=move.rookFrom~=nil
 local fork=0
 if t=="N" or t=="B" or t=="Q" or t=="P" then
  for square,piece in pairs(nextBoard) do
   if piece:sub(1,1)==enemy and kind(piece)~="P" and attacks(nextBoard,move.to,square) then fork+=1 end
  end
 end
 local kingApproach=distance(move.from,view.enemyKing)-distance(move.to,view.enemyKing)
 local net=kingAttack[id] and kingPressure(nextBoard,side,view.enemyKing)-view.exposed or 0
 local danger=id=="leila" and kingPressure(nextBoard,enemy,t=="K" and move.to or view.king) or view.danger
 local hanging=(id=="joshua" or id=="samantha" or id=="thiago") and
  pressure(nextBoard,enemy,move.to)>0 and pressure(nextBoard,side,move.to)==0
 local pawnBreak=t=="P" and center and (capture=="P" or view.closed>0 and advance>0)
 local passer=t=="P" and (id=="amara" or id=="anahit" or id=="luna") and passed(nextBoard,move.to,side)
 local traded=capture and 1 or 0
 if id=="timmy" then
  local queen=hunt and view.queen
  return (t=="N" and (not favorite or favorite==move.from) and 72 or 0) +
   (queen and ((move.to==queen and 260 or attacks(nextBoard,move.to,queen) and 95 or 0)+
     (distance(move.from,queen)-distance(move.to,queen))*22+fork*35) or 0)
 elseif id=="joshua" then
  return (development and 110 or 0)+(t=="P" and center and 55 or 0)+(castle and 92 or 0)-(hanging and 12 or 0)
 elseif id=="samantha" then
  return fork>=2 and 155 or (not capture and not hanging and 45 or 0)
 elseif id=="samir" then
  return (x>=5 and (kingApproach*19+fork*21+net*35) or 0)+(development and 38 or 0)
 elseif id=="amara" then
  return (capture=="Q" and 180 or 0)+(view.nonPawns<=4 and ((t=="K" and (4-math.abs(x-4.5))*21 or 0)+(passer and advance*85 or 0)) or 0)+traded*25
 elseif id=="diego" then
  return (view.uncastled or view.exposed>=3) and (net*66+kingApproach*14+(gives and 54 or 0)+(pawnBreak and 48 or 0)+(development and 26 or 0)) or net*26
 elseif id=="sadie" then
  return (view.closed>0 and ((pawnBreak and 125 or 0)+(t=="P" and plan and math.abs(x-plan)<=1 and 42 or 0)) or 0)+fork*12
 elseif id=="mateo" then
  local behind=false
  if t=="R" then
   for square,piece in pairs(nextBoard) do
    local px,py=xy(square)
    if piece==side.."P" and px==x and (side=="w" and py>y or side=="b" and py<y) and passed(nextBoard,square,side) then behind=true; break end
   end
  end
  return (t=="R" and ((y==(side=="w" and 7 or 2) and 90 or 0)+(filePawns(nextBoard,x)==0 and 43 or 0)+(behind and 75 or 0)) or 0)+
   (view.nonPawns<=8 and capture and capture~="R" and capture~="P" and 55 or 0)
 elseif id=="leila" then
  return (view.danger>=3 and ((view.danger-danger)*100+traded*45+(pawnBreak and 33 or 0)) or 0)+(castle and 45 or 0)-danger*24
 elseif id=="jaquan" then
  return net*24+(gives and 24 or 0)+fork*28+((view.threats>=2 and not capture and fork>0) and 54 or 0)
 elseif id=="zofia-kowalska" then
  local before=mobility(board,move.from,side)
  local after=mobility(nextBoard,move.to,side)
  return (development and 64 or 0)+(view.closed>0 and fork*24 or 0)+(center and 20 or 0)+
    math.max(0,after-before)*math.max(1,7-before)*3+(capture and fork>0 and 36 or 0)
 elseif id=="thiago" then
  local ownFile=select(1,xy(view.king)); local enemyFile=select(1,xy(view.enemyKing))
  local opposite=math.abs(ownFile-enemyFile)>=3
  return (opposite and t=="P" and math.abs(x-enemyFile)<=1 and not hanging and advance*75 or 0)+net*22
 elseif id=="anahit" then
  return (view.nonPawns<=10 and ((capture=="Q" or capture=="R") and 70 or traded*12) or 0)+
    (passer and advance*((x<=2 or x>=7) and 60 or 45) or 0)+(view.nonPawns<=6 and (t=="B" or t=="N") and fork*32 or 0)
 end
 return net*8+fork*8+(view.nonPawns<=5 and passer and advance*20 or 0)
end

local function repeatedKnight(state)
 local destination,consecutive,latest
 for index=#state.history,1,-1 do
  local move=state.history[index]
  if move.color==state.turn then
   if not destination then
    if state.board[move.to]~=state.turn.."N" then return nil end
    destination,consecutive,latest=move.to,1,move.to
   elseif move.to~=destination then return nil
   else consecutive+=1 end
   if consecutive==3 then return latest end
   destination=move.from
  end
 end
end

-- The beginner varies how much of the position they calculate. A quick
-- impression still weighs visible captures, development, and obvious danger.
local quickChance={[200]=.86,[400]=.68,[600]=.46,[800]=.30,[1000]=.18,[1200]=.10,[1400]=.05,[1600]=.02}
local function chooseQuickMove(engine,Bot,state,bot,view,favorite,hunt,plan,moves,random)
 table.sort(moves,function(a,b) return key(a)<key(b) end)
 local scores={}
 local best=-math.huge
 local baseline=Bot.evaluatePosition(state)
 for index,move in ipairs(moves) do
  local child=engine.searchApply(state,move)
  local piece=kind(state.board[move.from])
  local victim=value[kind(state.board[move.to])] or 0
  local score=math.clamp(-Bot.evaluatePosition(child)-baseline,-160,230)
  if pressure(child.board,view.enemy,move.to)>0 then
   local exposed=value[piece]-victim
   if exposed>0 then
    local defended=pressure(child.board,view.side,move.to)>0
    score-=math.min(defended and 55 or 145,exposed*(defended and .12 or .32))
   end
  end
  score+=math.clamp(style(engine,state,move,view,bot.id,favorite,hunt,plan),-55,85)*.6
  if victim>0 and state.lastMove and move.to==state.lastMove.to then score+=30 end
  scores[index]=score
  best=math.max(best,score)
 end
 local total=0
 local spread=bot.rating==200 and 145 or 105
 for index,score in ipairs(scores) do
  total+=math.exp((score-best)/spread)
  scores[index]=total
 end
 local pick=random()*total
 for index,weight in ipairs(scores) do
  if pick<weight then return moves[index] end
 end
 return moves[#moves]
end

local function chooseOpening(engine,state,bot,book,familyBook,random)
 local bookPlies=({timmy=0,joshua=4,samantha=6,samir=8,amara=10,diego=12})[bot.id] or 14
 if #state.history>=bookPlies then return nil end
 local position=engine.positionKey(state)
 local preferred=state.turn=="w" and bot.white or bot.black
 local candidates={}
 for _,family in ipairs(preferred) do
  for _,move in ipairs(familyBook[family] and familyBook[family][position] or {}) do candidates[move]=true end
 end
 if bot.id=="toxic-bot" then for _,move in ipairs(book[position] or {}) do candidates[move]=true end end
 if not next(candidates) then return nil end
 local matching={}
 for _,move in ipairs(engine.allLegal(state)) do if candidates[key(move)] then table.insert(matching,move) end end
 table.sort(matching,function(a,b) return key(a)<key(b) end)
 if #matching>0 then return matching[math.min(#matching,1+math.floor(random()*#matching))] end
end

local function chooseStunt(engine,Bot,state,details,strongest,options,view)
 -- Only use a proven forced win. A promising static score is insufficient.
 if not details.score or details.score<30000 or details.depth<3 then return strongest end
 local optionsForProof={depth=math.min(10,details.depth+2),timeMs=300,nodes=24000,checkpoint=options.checkpoint}
 local candidates={}
 for _,move in ipairs(engine.allLegal(state)) do
  if key(move)~=key(strongest) then
   local child=engine.apply(state,move,false)
   local piece=kind(state.board[move.from])
   local attack=pressure(child.board,view.enemy,move.to)
   local castlingRights=(state.castling or {})[view.side.."K"] or (state.castling or {})[view.side.."Q"]
   if (piece=="K" and not move.rookFrom and castlingRights) or
      (piece~="K" and value[piece]>=320 and attack>0 and (value[kind(state.board[move.to])] or 0)<value[piece]) then
    table.insert(candidates,move)
   end
  end
 end
 table.sort(candidates,function(a,b) return key(a)<key(b) end)
 for index=1,math.min(#candidates,options.playerEstimate and options.playerEstimate>100 and 3 or 2) do
  local move=candidates[index]
  local child=engine.apply(state,move,false)
  local _,proof=Bot.choose(engine,child,"Max",optionsForProof)
  if proof and proof.depth>=math.min(3,details.depth) and proof.score and proof.score< -30000 then
   details.reason="verified forced-win stunt"
   return move
  end
 end
 return strongest
end

function Personality.choose(engine,Bot,state,bot,settings)
 local random=settings.random or math.random
 local book=chooseOpening(engine,state,bot,settings.book,settings.families,random)
 if book then return book,{depth=0,reason="preferred opening"} end
 local view=positionFeatures(state)
 local favorite,hunt,plan=priorStyle(state,settings.snapshots or {})
 hunt=hunt and view.queen~=nil
 local strength=bot.rating
 local rolled=random()
 if (bot.id=="timmy" and hunt and rolled>.97) then strength=600
 elseif bot.id=="samantha" and view.threats<2 and rolled>.87 then strength=900
 elseif bot.id=="samir" and view.exposed>=3 and rolled>.86 then strength=1000 end
 local moves
 local resting=bot.id=="timmy" and repeatedKnight(state)
 if resting then
  local alternatives={}
  for _,move in ipairs(engine.allLegal(state)) do
   if move.from~=resting then table.insert(alternatives,move) end
  end
  if #alternatives>0 then moves=alternatives end
 end
 local quick=quickChance[bot.rating]
 if quick and rolled<quick and strength==bot.rating then
  local move=chooseQuickMove(engine,Bot,state,bot,view,favorite,hunt,plan,moves or engine.allLegal(state),random)
  return move,{depth=0,reason="plays by first impression",strength=strength,hunt=hunt and bot.id=="timmy" or false}
 end
 local search={rootMoves=moves,gameplay=true,lines=bot.id~="toxic-bot",checkpoint=settings.checkpoint,random=random}
 if type(strength)=="number" and strength>=1800 then
  search.lines=nil
  search.styleLines=caps[bot.id]
 end
 if settings.nodes then search.nodes=settings.nodes; search.clock=function() return 0 end end
 if bot.id=="jaquan" and view.threats>=2 then search.depth=6; search.nodes=settings.nodes or 33000 end
 local strongest,details=Bot.choose(engine,state,strength,search)
 if not strongest or not details then return strongest,details end
 details.reason="engine choice"
 details.strength=strength
 details.hunt=hunt and bot.id=="timmy" or false
 if bot.id=="toxic-bot" then return chooseStunt(engine,Bot,state,details,strongest,settings,view),details end
 if not details.lines or math.abs(details.score)>30000 then return strongest,details end
 local cap=caps[bot.id]
 if bot.id=="timmy" and hunt then cap=520 end
 if bot.id=="samantha" and view.closed==0 and view.threats>=2 then cap+=120 end
 local chosen,bestUtility=strongest,-math.huge
 if settings.trace then details.styleCandidates={} end
 for _,line in ipairs(details.lines) do
  local loss=details.score-line.score
  if loss<=cap and line.score> -30000 then
   local bonus=style(engine,state,line.move,view,bot.id,favorite,hunt,plan)
   if settings.trace then table.insert(details.styleCandidates,{move=line.move,loss=loss,style=bonus}) end
   local utility=bonus*(bot.id=="luna" and .25 or math.min(1,cap/90))-loss+random()*math.min(40,cap*.30)
   if utility>bestUtility then
    chosen,bestUtility=line.move,utility
    details.reason=key(strongest)==key(chosen) and "engine choice" or styleReason[bot.id]
    details.chosenScore=line.score
   end
  end
 end
 return chosen,details
end
return Personality
