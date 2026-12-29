const assert=require('node:assert/strict');
require('../docs/engine');
const S=require('../docs/study');
const near=(x,y)=>assert(Math.abs(x-y)<1e-8,x+' ≠ '+y);
// Independent five-card evaluator. Compare all 21 five-card selections.
function five(cs){
 const ranks=cs.map(x=>2+(x>>2)).sort((a,b)=>b-a);
 const groups=[...new Set(ranks)].map(x=>[ranks.filter(y=>y===x).length,x]).sort(([a,x],[b,y])=>b-a||y-x);
 const flush=cs.every(c=>c%4===cs[0]%4);
 const straight=groups.length===5&&(ranks[0]-ranks[4]===4?ranks[0]:ranks.join()==='14,5,4,3,2'?5:0);
 const [n,m]=groups.map(x=>x[0]);
 const cat=straight&&flush?8:n===4?7:n===3&&m===2?6:flush?5:straight?4:n===3?3:n===2&&m===2?2:n===2?1:0;
 const order=straight?[straight]:groups.map(x=>x[1]);
 return cat*16**5+order.reduce((a,x,i)=>a+x*16**(4-i),0);
}
function best(cs){
 let m=0;
 for(let a=0;a<cs.length;a++)for(let b=0;b<a;b++)m=Math.max(m,five(cs.filter((_,i)=>i!==a&&i!==b)));
 return m;
}
for(const k in S.names)for(let i=0;i<12;i++){
 const l=S.make(k,i),{hero,board,opp,steps}=l,known=[...hero,...board,...opp];
 assert.equal(new Set(known).size,known.length);
 for(const s of steps)assert(typeof s.value==='string'||Number.isFinite(s.value));
 const live=Array.from({length:52},(_,i)=>i).filter(x=>!known.includes(x));
 if(k==='outs'){
  const n=live.filter(c=>{
   const six=[...known,c];
   return six.some((_,j)=>[4,5,8].includes(Math.floor(five(six.filter((_,i)=>i!==j))/16**5)));
  }).length;
  assert.equal(steps[0].value,n);
  near(steps[2].value,100*(n*(47-n)+n*(n-1)/2)/1081);
 }
 if(opp.length&&i<6){
  const tally=[0,0,0],turnScore=new Map(live.map(x=>[x,0]));
  for(const x of live)for(const y of board.length===4?[null]:live.filter(y=>y>x)){
   const b=[...board,x];if(y!==null)b.push(y);
   const result=1+Math.sign(best([...hero,...b])-best([...opp,...b]));
   tally[result]++;
   if(y!==null)for(const card of [x,y])turnScore.set(card,turnScore.get(card)+result/2);
  }
  const [loss,tie,win]=tally;
  if(board.length===4)assert.equal(steps[0].value,win);
  else if(new Set(turnScore.values()).size>1){
   assert.equal(steps.length,5);
   near(steps[1].value,100*Math.max(...turnScore.values())/44);
  }
  near(steps.at(-3).value,100*(win+.5*tie)/(loss+tie+win));
 }
}
near(S.price(30,10).value,25);
near(S.make('price',1).steps[0].value,16);
near(S.make('price',1).steps[1].value,25);
near(S.make('implied',0).steps[2].value,45);
near(S.make('bluff',3).steps[2].value,-7.6);
near(S.make('range',0).steps[2].value,30);
assert.equal(S.make('range',2).steps.at(-1).value,'Равны');
assert.equal(S.make('bubble',0).steps.at(-1).value,'Пас');
console.log('study OK');
