const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const isBaseline=process.argv.includes('--baseline');
process.env.FMFILE ||= path.resolve(__dirname,'../../执掌绿茵.html');
require('./shim.cjs');if(process.env.SIX_QUICK_SCORE)require('./six-fixes-quick-score.cjs');
let random=4242;
Math.random=()=>((random=(Math.imul(1664525,random)+1013904223)>>>0)/2**32);
const out=path.resolve(__dirname,'../../output/six-fixes-20261207');
fs.mkdirSync(out,{recursive:true});
const seed=Number(process.env.SIX_SEED||4242);
newWorld(seed,'Manchester City');
SAVE_PAUSED=true;
const year=WORLD.season;
const {applyResult:apply,transferPlayer:transfer,endSeason:settle,contractReminder:reminder}=global;
const scoreProfile=process.env.SIX_QUICK_SCORE?'-quick':'';
const economics={aiTransfers:0,aiPaidTransfers:0,aiSpending:0};
const reminders=[];
global.contractReminder=stage=>{
  if(!WORLD.ctrRem?.[WORLD.season+'_'+stage])reminders.push({stage,day:WORLD.day});
  return reminder(stage);
};
global.transferPlayer=(pid,to,fee,...rest)=>{
  const from=P(pid)?.clubId;
  const result=transfer(pid,to,fee,...rest);
  if(result&&from>=0&&from!==WORLD.userClub&&to!==WORLD.userClub){
    economics.aiTransfers++;
    if(fee>0)economics.aiPaidTransfers++;
    economics.aiSpending+=fee;
  }
  return result;
};
let matches=0;
global.applyResult=(f,m)=>{const ok=apply(f,m);if(ok)matches++;return ok;};
const median=values=>{const x=values.sort((a,b)=>a-b),i=Math.floor(x.length/2);return x.length%2?x[i]:(x[i]+x[i-1])/2;};
global.endSeason=()=>{
  const clubFixtures=WORLD.fixtures, all=[...clubFixtures,...nationalFixtures()];
  const days=new Map(),gaps={sameDay:0,oneDay:0,twoDays:0,threeInFour:0}, conflicts={};
  for(const f of all)for(const id of [f.home,f.away]){
    if(!days.has(id))days.set(id,[]);
    days.get(id).push(f);
  }
  for(const games of days.values()){
    games.sort((a,b)=>a.day-b.day);
    for(let i=1;i<games.length;i++){
      const delta=games[i].day-games[i-1].day;
      if(delta===0)gaps.sameDay++;
      if(delta===1)gaps.oneDay++;
      if(delta===2)gaps.twoDays++;
      if(delta<=2){const key=games[i-1].comp+'→'+games[i].comp+' ('+delta+')';conflicts[key]=(conflicts[key]||0)+1;}
      if(i>=2&&games[i].day-games[i-2].day<=3)gaps.threeInFour++;
    }
  }
  const lastDay=Math.max(...all.map(f=>f.day));
  const finals=Object.fromEntries(Object.entries(WORLD.euro).map(([k,E])=>[k,E.finalDay]));
  const completed={domestic:WORLD.cups.every(c=>c.winner!=null),playoffs:WORLD.playoffs.every(p=>p.done&&(p.winner!=null||!p.rounds.length)),euro:Object.values(WORLD.euro).every(E=>E.winner!=null),world:WORLD.wcl?.stage==='F',club:Object.values(WORLD.clubCups).every(E=>E.stage==='D'||E.stage==='F'),national:Object.values(WORLD.nationalCups).every(E=>E.stage==='D'||E.stage==='F')};
  const transferWarnings=WORLD.clubs.filter(c=>avail(c)<0).length;
  const tiers=Object.fromEntries([...new Set(WORLD.clubs.map(c=>c.tier))].sort().map(t=>[t,median(WORLD.clubs.filter(c=>c.tier===t).map(c=>avail(c)))]));
  const report={seed,year,quickScore:!!process.env.SIX_QUICK_SCORE,matches,nationalMatches:nationalFixtures().filter(f=>f.played).length,completed,lastDay,settlement:WORLD.day,finals,gaps,conflicts,reminders,economics:{...economics,playerAvailable:avail(UC()),tierMedian:tiers,negativeAvailable:transferWarnings,maxClubCash:Math.max(...WORLD.clubs.map(c=>c.finance.balance)),negativeCash:WORLD.clubs.filter(c=>c.finance.balance<0).length}};
  console.log(JSON.stringify(report));
  fs.writeFileSync(path.join(out,(isBaseline?'baseline':'season')+scoreProfile+'-'+seed+'.json'),JSON.stringify(report,null,2)+'\n');
  assert(all.every(f=>f.played));
  assert(Object.values(completed).every(Boolean),JSON.stringify(completed));
  if(!isBaseline){
    assert.equal(gaps.sameDay,0);
    assert.equal(gaps.oneDay,0);
    assert.equal(gaps.threeInFour,0);
    assert.equal(lastDay,finals.CL);
    assert.equal(WORLD.day,lastDay+1);
    assert(clubFixtures.every(f=>!isInternationalBreak(f.day)));
    assert(clubFixtures.filter(f=>f.comp==='WCL').every(f=>dateOf(f.day).getDay()!==1));
    assert(clubFixtures.filter(f=>f.comp==='PO').every(f=>f.day<SEASON_DAYS));
    assert.equal(reminders.find(x=>x.stage==='final')?.day,lastFixtureDay()-14);
    for(const cup of WORLD.cups){
      const final=clubFixtures.find(f=>f.comp==='C'&&f.nation===cup.nation&&f.neutral);
      assert(final?.day>=satOf(41));
    }
  }
  if(!isBaseline&&process.env.SIX_COMPARE_BASELINE){
    const baseline=JSON.parse(fs.readFileSync(path.join(out,'baseline'+scoreProfile+'-'+seed+'.json'),'utf8'));
    const change=economics.aiTransfers/baseline.economics.aiTransfers-1;
    assert(Math.abs(change)<=.30,'AI 之间成交通量变化 '+(100*change).toFixed(1)+'%');
  }
  validateWorld(WORLD);
  settle();
  if(!isBaseline)assert.equal(Math.max(...WORLD.fixtures.filter(f=>f.comp==='L').map(f=>f.day)),satOf(40));
};
for(let steps=0;WORLD.season===year;steps++){
  assert(steps<SEASON_DAYS*3);
  if(steps%30===0)console.error('进度',WORLD.day,matches,economics.aiTransfers);
  const result=advance();
  assert.notEqual(result.t,'over');
  if(result.t==='match'){
    const f=result.fx;
    CURMATCH=runMatch(createMatch(f.home,f.away,{record:false,userSide:f.home===(f.national?WORLD.userNation:WORLD.userClub)?0:1,...knockoutOpts(f)}));
    finishUserMatch();
  }
  clearTimeout(SAVE_TIMER);
  SAVE_PAUSED=true;
  if(process.env.SIX_MARKET_ONLY&&WORLD.day>winterDay()+30){
    console.log(JSON.stringify({day:WORLD.day,seed,quickScore:!!process.env.SIX_QUICK_SCORE,...economics}));
    break;
  }
}
