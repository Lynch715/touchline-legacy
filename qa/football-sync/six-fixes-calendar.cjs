const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
process.env.FMFILE ||= path.resolve(__dirname,'../../执掌绿茵.html');
require('./shim.cjs');
require('./six-fixes-quick-score.cjs');

const results=[];
for(const year of (process.env.SIX_YEAR?[Number(process.env.SIX_YEAR)]:[2026,2027,2028])){
  newWorld(4242,'Manchester City');
  SAVE_PAUSED=true;
  if(year!==WORLD.season){WORLD.season=year;buildSeason();}
  for(let day=0;day<SEASON_DAYS;day++){
    WORLD.day=day;
    for(const f of WORLD.fixtures.filter(f=>f.comp==='L'&&!f.played&&f.day===day)){
      const h=C(f.home),a=C(f.away),delta=h.rep-a.rep;
      const home=rnd()<.5+delta/210;
      f.played=true;f.hg=home?2:1;f.ag=home?1:2;
      for(const [c,gf,ga] of [[h,f.hg,f.ag],[a,f.ag,f.hg]]){
        const stats=c.seasonStats;
        stats.p++;stats.gf+=gf;stats.ga+=ga;
        if(gf>ga){stats.w++;stats.pts+=3;}else stats.l++;
      }
    }
    simDay(day,false);
    playoffsDayEnd(day);
  }
  const all=[...WORLD.fixtures,...nationalFixtures()];
  const last=Math.max(...all.map(f=>f.day));
  const seen=new Map(),conflicts=[];
  for(const f of all.slice().sort((a,b)=>a.day-b.day)){
    for(const id of [f.home,f.away]){
      const previous=seen.get(id);
      if(previous&&f.day-previous.day<3)conflicts.push([id,previous.comp,previous.day,f.comp,f.day]);
      seen.set(id,f);
    }
  }
  const result={year,fixtures:all.length,oneDay:conflicts.filter(([, ,a, ,b])=>b-a===1).length,twoDays:conflicts.filter(([, ,a, ,b])=>b-a===2).length,conflicts,last,championsLeague:WORLD.euro.CL.finalDay,
    cups:WORLD.cups.filter(c=>c.winner==null).map(c=>c.name),
    playoffs:WORLD.playoffs.filter(p=>!p.done).map(p=>[p.name,p.cur,p.calendarError]),
    euro:Object.values(WORLD.euro).filter(E=>E.stage!=='F').map(E=>E.code),
    continental:Object.values(WORLD.clubCups).filter(E=>E.stage!=='F'&&E.stage!=='D').map(E=>E.code),
    national:Object.values(WORLD.nationalCups).filter(E=>E.stage!=='F'&&E.stage!=='D').map(E=>E.code)};
  results.push(result);console.log(JSON.stringify(result));
  clearTimeout(SAVE_TIMER);
}
fs.writeFileSync(path.resolve(__dirname,'../../output/six-fixes-20261207/calendar-dynamic'+(process.env.SIX_YEAR?'-'+process.env.SIX_YEAR:'')+'.json'),JSON.stringify(results,null,2)+'\n');
for(const result of results){
  assert.equal(result.oneDay,0);
  assert(result.conflicts.every(([, ,a, ,b])=>b>a));
  assert.equal(result.last,result.championsLeague);
  for(const key of ['cups','playoffs','euro','continental','national'])assert.deepEqual(result[key],[]);
}
