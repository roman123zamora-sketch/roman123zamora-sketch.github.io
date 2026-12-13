-- Offline-only exhaustive bounded mate verification. A search cutoff has no
-- truth value. Defender nodes certify every reply or return a refutation.
local Challenge={}
local exhausted={}
local function moveKey(move)
 return move.from..move.to..(move.promotion or "")
end

function Challenge.mate(engine,root,options)
 local owner=root.turn
 local nodes=0
 local deadline=os.clock()+options.seconds
 local function visit()
  nodes+=1
  if nodes>options.nodes or os.clock()>deadline then error(exhausted,0) end
 end
 local cache={}
 local search
 local function visitPosition(state,remaining,tree,preferred,positionKey)
  visit()
  local legal=engine.allLegal(state)
  local solving=state.turn==owner
  if #legal==0 then
   if not solving and engine.inCheck(state,state.turn) then return {plies=0} end
   return nil
  end
  local count=state.positions[positionKey] or 0
  if remaining<=0 or count>=5 or state.halfmove>=150 or engine.insufficientMaterial(state) then return nil end
  -- No repetition claim is possible before eight reversible plies.
  if not solving and (count>=3 or state.halfmove>=100 or
     (state.halfmove>=7 and engine.mayClaimWithMove(state))) then return nil end
  local checks=engine.checkingMoveTester(state)
  if solving and remaining==1 and not tree then
   for _,move in ipairs(legal) do
    if checks(move) then
     visit()
     if not engine.hasLegal(engine.searchApply(state,move)) then return {plies=1} end
    end
   end
   return nil
  end
  preferred=preferred or (options.hints and options.hints[positionKey])
  local ranks={}
  for _,move in ipairs(legal) do
   local key=moveKey(move)
   ranks[key]=(key==preferred and 8 or 0)+(checks(move) and 4 or 0)+(state.board[move.to] and 2 or 0)+(move.promotion and 1 or 0)
  end
  table.sort(legal,function(a,b)
   local left,right=moveKey(a),moveKey(b)
   return ranks[left]>ranks[right] or ranks[left]==ranks[right] and left<right
  end)
  local chosen
  local branches=tree and {} or nil
  local rejected=tree and solving and {} or nil
  for _,move in ipairs(legal) do
   if solving and remaining==1 and not checks(move) then
    if rejected then table.insert(rejected,{move=move}) end
    continue
   end
   local after=engine.apply(state,move,false)
   local child,refutation=search(after,remaining-(solving and 1 or 0),tree,nil)
   if not child then
    if not solving then return nil,move end
    if rejected then table.insert(rejected,{move=move,reply=refutation}) end
   else
    local branch={move=move,next=tree and child or nil,plies=child.plies+1}
    if not chosen or (solving and branch.plies<chosen.plies) or (not solving and branch.plies>chosen.plies) then chosen=branch end
    if solving and not tree then return branch end
    if branches then table.insert(branches,branch) end
   end
  end
  if not chosen then return nil end
  return {plies=chosen.plies,default=tree and chosen.move or nil,branches=branches,rejected=rejected}
 end
 search=function(state,remaining,tree,preferred)
  local key=state.proofKey or engine.positionKey(state)
  -- Captures and pawn moves reset the reversible segment. Reuse results
  -- only when the horizon cannot reach a history-dependent draw claim.
  local horizon=2*remaining-(state.turn==owner and 1 or 0)
  local historyIndependent=state.halfmove==0 or state.halfmove+horizon<8
  if not historyIndependent then return visitPosition(state,remaining,tree,preferred,key) end
  local id=key..":"..remaining
  local known=cache[id]
  if known and (not tree or not known.proof) then return known.proof,known.reply end
  local proof,reply=visitPosition(state,remaining,tree,preferred,key)
  if not tree then cache[id]={proof=proof,reply=reply} end
  return proof,reply
 end
 local function verify()
  if not search(root,options.moves,false,options.firstMove) then return {status="fails"} end
  if search(root,options.moves-1,false,options.firstMove) then return {status="shorter"} end
  local tree=assert(search(root,options.moves,true,options.firstMove))
  return {status="passes",tree=tree}
 end
 local ok,result=pcall(verify)
 if not ok then
  if result~=exhausted then error(result,0) end
  result={status="unresolved"}
 end
 result.nodes=nodes
 return result
end

-- Convert the certified tree to board-playback steps. Save the complete tree
-- for audits while the board uses the longest defense and all solver choices.
function Challenge.puzzle(engine,state,result,metadata)
 local function public(position)
  local frame=engine.public(position)
  frame.history=nil
  return frame
 end
 local serialize
 local function afterBranch(before,branch)
  local after=engine.apply(before,branch.move,false)
  local step={move=branch.move,legal=engine.allLegal(before)}
  local continuation=branch.next
  local response=continuation.default
  local following={steps={},line={}}
  if response then
   local reply
   for _,other in ipairs(continuation.branches) do
    if moveKey(other.move)==moveKey(response) then reply=other; break end
   end
   step.response=response
   step.afterMove=public(after)
   after=engine.apply(after,response,false)
   following=serialize(after,assert(reply).next)
   table.insert(following.line,1,response)
  end
  step.position=public(after)
  table.insert(following.steps,1,step)
  table.insert(following.line,1,branch.move)
  return following
 end
 serialize=function(before,tree)
  local chosen
  local alternatives={}
  for _,branch in ipairs(tree.branches) do
   local continuation=afterBranch(before,branch)
   if moveKey(branch.move)==moveKey(tree.default) then chosen=continuation
   else table.insert(alternatives,continuation) end
  end
  local step=assert(chosen).steps[1]
  step.alternatives=alternatives
  step.rejected={}
  for _,branch in ipairs(tree.rejected) do table.insert(step.rejected,branch.move) end
  return chosen
 end
 assert(result.status=="passes")
 local puzzle=serialize(state,result.tree)
 local origin=engine.public(state)
 origin.castling=state.castling
 origin.ep=state.ep
 puzzle.id=metadata.id
 puzzle.revision=1
 puzzle.challenge=true
 puzzle.category="checkmate"
 puzzle.difficulty=3000
 puzzle.side=state.turn
 puzzle.origin=origin
 puzzle.objective={type="mate",moves=(result.tree.plies+1)/2}
 puzzle.verification={status=result.status,nodes=result.nodes,tree=result.tree,settings=metadata.settings}
 return puzzle
end

return Challenge
