const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
process.env.FMFILE ||= path.resolve(__dirname,'../../执掌绿茵.html');
require('./shim.cjs');
const out=path.resolve(__dirname,'../../output/six-fixes-20261207');
fs.mkdirSync(out,{recursive:true});
const results={};
function check(name,fn){
  try {results[name]={pass:true,details:fn()};}
  catch(error){results[name]={pass:false,error:error.stack};console.error(name,error.stack);}
  finally{resetMatchSession(true);clearTimeout(SAVE_TIMER);}
}
function fresh(){newWorld(4242,'Manchester City');SAVE_PAUSED=true;return UC();}
const modal={title:'',body:''};
global.openModal=(title,body)=>Object.assign(modal,{title,body});
global.closeModal=()=>{};
const copy=x=>structuredClone(x);
check('替补上限、旧预设、旧档和换人规则',()=>{
  const c=fresh(),lineup=copy(c.lineup),bench=copy(c.subs);
  assert.equal(BENCH_MAX,12);
  assert.equal(NATIONAL_BENCH_MAX,15);
  assert.equal(bench.length,12);
  assert(bench.some(id=>P(id).pos==='GK'));
  for(const [i,n] of [7,9].entries()){
    c.subs=bench.slice(0,n);
    assert(presetSave(i));
    assert(presetApply(i));
    assert.deepEqual(c.lineup,lineup);
    assert.deepEqual(c.subs.slice(0,n),bench.slice(0,n));
    assert.equal(c.subs.length,12);
  }
  c.subs=bench.slice(0,7);
  adoptWorld(copy(WORLD));
  assert.deepEqual(UC().lineup,lineup);
  assert.deepEqual(UC().subs,bench.slice(0,7));
  const opp=WORLD.clubs.find(x=>x.id!==UC().id);
  const M=createMatch(UC().id,opp.id);
  assert.equal(M.teams[0].bench.length,12);
  assert.equal(subLimit(M),5);
  M.extraTime=true;M.rules.extraSub=true;
  assert.equal(subLimit(M),6);
  const small=UC();small.squad=[...lineup,...bench.slice(0,6)];
  repairLineup(small);assert.equal(small.subs.length,6);
  return {newBench:bench.length,shortSquad:17,shortBench:6,oldPresets:[7,9],regularSubs:5,extraTimeWithExtraSub:6};
});
check('确认、伤停和母队回避、取消与再次开启、调整后开赛、国家队',()=>{
  const c=fresh(),f=nextUserFixture();
  WORLD.day=f.day;
  const bad=c.lineup[1],loan=c.lineup[2], opp=f.home===c.id?f.away:f.home;
  P(bad).injury=9;P(loan).loan={owner:opp};
  let dirty=0;
  const mark=markDirty;
  global.markDirty=()=>{dirty++;};
  try{
    assert.equal(advance().fx,f);
    assert(startUserMatch(f));
    assert.equal(CURMATCH,null);
    assert.equal(modal.title,'赛前阵容确认');
    assert(modal.body.includes(P(bad).cn+'（受伤）'));
    assert(modal.body.includes(P(loan).cn+'（对阵母队）'));
    assert.equal(dirty,0);
    closeModal();
    assert.equal(advance().fx,f);
    assert(startUserMatch(f));
    assert.equal(dirty,0);
    const player=c.squad.find(id=>!c.lineup.includes(id)&&id!==bad);
    assert(setClubStarter(1,player));
    assert(showPreMatch(f));
    assert.equal(PREMATCH.lineup[1],player);
    const xi=PREMATCH.lineup.filter(id=>id!=null);
    assert(confirmPreMatch());
    assert.deepEqual(CURMATCH.teams[CURMATCH.userSide].men.map(m=>m.id),xi);
    assert.equal(startUserMatch(f),false);
    resetMatchSession(true);
    const nf=nationalFixtures()[0];
    WORLD.userNation=nf.home;WORLD.day=nf.day;
    assert(startUserMatch(nf));
    const expected=nationalPreview(nf.home,nf);
    assert.deepEqual(PREMATCH.lineup,expected.lineup);
    adjustPreMatch();
    assert.equal(NAT_SCOPE,'nation');
    assert.equal(VIEW,'tactics');
    assert(showPreMatch(nf));
    assert(confirmPreMatch());
    assert.equal(CURMATCH.national,nf.comp);
    assert.deepEqual(CURMATCH.teams[0].men.map(m=>m.id),expected.lineup);
  }finally{global.markDirty=mark;}
});
check('手动留空、伤停补位、赛场一致与旧档读取',()=>{
  const c=fresh(),f=nextUserFixture();
  WORLD.day=f.day;
  for(const id of c.subs.slice(9))benchRemove(id);
  const before=copy(c.subs);
  assert.equal(c.benchSize,9);
  assert(showPreMatch(f));
  assert(!modal.body.includes('已自动补入'));
  assert.equal(preMatchLineup(f).model.subs.length,9);
  const injured=P(before[0]),suspended=P(before[1]);
  injured.injury=9;suspended.susp=1;
  const model=preMatchLineup(f);
  assert.equal(model.added,2);
  assert.deepEqual(new Set(model.reasons),new Set(['受伤','停赛']));
  assert.equal(model.model.subs.length,9);
  assert.deepEqual(c.subs,before);
  assert(showPreMatch(f));
  assert(modal.body.includes('已自动补入 2 人'));
  assert(confirmPreMatch());
  assert.deepEqual(CURMATCH.teams[CURMATCH.userSide].bench,model.model.subs);
  adoptWorld(copy(WORLD));SAVE_PAUSED=true;
  assert.equal(UC().benchSize,9);
  assert.deepEqual(UC().subs,before);
});
check('英镑 B/M/K 边界和千位格式',()=>{
  assert.deepEqual([0,96000,4360000,416145000,1472570000,-101300].map(money),
    ['£0K','£96K','£4.4M','£416.1M','£1.47B','-£101K']);
});
check('阵容排序、跨列排序与阵容变更',()=>{
  const c=fresh(),cols=[{k:'st',v:p=>squadRosterRank(c,p)},{k:'ca',v:p=>p.ca}];
  const rows=()=>sortedRows(cols,c.squad.map(P));
  SORT={k:'st',d:1};
  assert.deepEqual(rows().slice(0,23).map(p=>p.id),[...c.lineup,...c.subs]);
  SORT={k:'ca',d:-1};
  assert(rows().every((p,i,a)=>!i||a[i-1].ca>=p.ca));
  SORT={k:'st',d:1};
  const incoming=c.subs[0];
  assert(setClubStarter(0,incoming));
  assert.equal(rows()[0].id,incoming);
  benchRemove(c.subs[0]);
  assert.deepEqual(rows().slice(11,11+c.subs.length).map(p=>p.id),c.subs);
});
check('开档身价、合同、年龄、要价与一次性迁移',()=>{
  const c=fresh(),all=Object.values(WORLD.players);
  const stars={Haaland:['哈兰德',173.2e6],Hakimi:['哈基米',112.5e6],Dembele:['登贝莱',116.7e6],Bartesaghi:['巴尔泰萨吉',28.4e6],Wilson:['凯恩·威尔逊',6.3e6]};
  const sample={};
  for(const [key,[name,want]] of Object.entries(stars)){
    const p=all.filter(p=>p.cn.includes(name)||key==='Dembele'&&/Ousmane Demb/i.test(p.rosterName||p.name||'')).sort((a,b)=>b.ca-a.ca)[0];
    assert(p,name);sample[key]=p.value;assert(Math.abs(p.value/want-1)<=.10,JSON.stringify(sample));
  }
  const outliers=all.filter(p=>ovr(p)<75&&p.value>30e6).length;
  assert(outliers<=20);
  assert(all.filter(p=>ovr(p)>=85&&p.age<30).every(p=>p.value>=50e6));
  const p=c.lineup.map(P).find(p=>p.cn.includes('哈兰德'));
  const contract=[3,2,1,0].map(y=>calcValue({...p,contract:WORLD.season+y}));
  assert(contract.every((v,i)=>!i||v<contract[i-1])&&contract[2]>=contract[0]*.75);
  const ages=[27,28,29].map(age=>calcValue({...p,age}));
  assert(ages.every((v,i)=>!i||v<ages[i-1]&&v>=ages[i-1]*.75));
  p.contract=WORLD.season+1;p.value=calcValue(p);
  assert(askingPrice(p)>=p.value);
  const situation={morale:p.morale,injury:p.injury};
  p.morale=35;p.injury=25;
  assert(askingPrice(p)>=p.value);
  Object.assign(p,situation);
  delete WORLD.valueV3;
  p.value=1;
  const fixedFields=w=>crypto.createHash('sha256').update(JSON.stringify([
    Object.values(w.players).map(p=>[p.id,p.ca,p.pa,p.contract,p.wage]),w.clubs.map(c=>c.finance),w.fixtures,w.offers
  ])).digest('hex');
  const input=copy(WORLD),fixed=fixedFields(input);
  adoptWorld(input);SAVE_PAUSED=true;
  assert.equal(fixedFields(WORLD),fixed);
  assert.equal(WORLD.valueV3,1);
  assert.equal(P(p.id).value,calcValue(P(p.id)));
  P(p.id).value+=10000;
  const adjusted=P(p.id).value;
  adoptWorld(copy(WORLD));assert.equal(P(p.id).value,adjusted);
  return {sample,outliers,contract,ages,city:UC().squad.map(P).reduce((sum,p)=>sum+p.value,0)};
});
if(process.env.SIX_LEGACY_SAVE)check('载入实际旧版赛历与报价、跨季生成新日期',()=>{
  const old=JSON.parse(fs.readFileSync(process.env.SIX_LEGACY_SAVE,'utf8'));
  const before=JSON.stringify(old.fixtures),offers=JSON.stringify(old.offers),xi=copy(old.clubs[old.userClub].lineup),bench=copy(old.clubs[old.userClub].subs);
  adoptWorld(old);SAVE_PAUSED=true;
  assert.equal(JSON.stringify(WORLD.fixtures),before);
  assert.equal(JSON.stringify(WORLD.offers),offers);
  assert.deepEqual(UC().lineup,xi);
  assert.deepEqual(UC().subs,bench);
  assert.equal(WORLD.valueV3,1);
  const oldEnd=Math.max(...WORLD.fixtures.filter(f=>f.comp==='L').map(f=>f.day));
  const oldDate=fmtDateShort(dateOf(oldEnd));
  WORLD.season++;WORLD.day=0;buildSeason();
  const newEnd=Math.max(...WORLD.fixtures.filter(f=>f.comp==='L').map(f=>f.day));
  assert.equal(newEnd,satOf(40));
  return {oldLeagueEnd:oldDate,newLeagueEnd:fmtDateShort(dateOf(newEnd)),legacyBench:bench.length,offer:WORLD.offers?.[0]?.fee};
});
check('三个种子 × 三个开赛年静态赛历',()=>{
  const calendars=[];
  for(const seed of [4242,17017,88303]){
    newWorld(seed,'Manchester City');SAVE_PAUSED=true;
    for(const year of [2026,2027,2028]){
      if(WORLD.season!==year){WORLD.season=year;buildSeason();}
      const all=WORLD.fixtures,league=all.filter(f=>f.comp==='L');
      const breakGames=all.filter(f=>isInternationalBreak(f.day));
      assert.equal(breakGames.length,0);
      for(const lg of WORLD.leagues.filter(l=>l.rounds)){
        const fixtures=league.filter(f=>f.lg===lg.lg);
        assert(fixtures.filter(f=>f.round===lg.rounds).every(f=>f.day===satOf(40)));
        const weeks=[...new Set(fixtures.map(f=>Math.floor((f.day-WORLD.calStart)/7)))].sort((a,b)=>a-b);
        for(let i=1;i<weeks.length;i++)assert(weeks[i]-weeks[i-1]<=(weeks[i-1]>=18&&weeks[i]<=24?4:3),lg.name+' '+weeks);
      }
      const last=Object.values(WORLD.euro).map(E=>fmtDateShort(dateOf(E.finalDay)));
      assert(WORLD.euro.CL.finalDay<SEASON_DAYS);
      assert(WORLD.euro.CL.finalDay>WORLD.euro.EL.finalDay);
      assert(WORLD.cups.every(c=>!c.days.length||c.days.at(-1)===satOf(41)));
      assert(WORLD.wcl.gdays.concat(WORLD.wcl.kdays).every(d=>[3,4].includes(dateOf(d).getDay())));
      const same=new Set();let twoDays=0,oneDay=0;
      for(const f of all.sort((a,b)=>a.day-b.day))for(const id of [f.home,f.away]){
        assert(!same.has(id+':'+f.day));
        if(same.has(id+':'+(f.day-1)))oneDay++;
        if(same.has(id+':'+(f.day-2)))twoDays++;
        same.add(id+':'+f.day);
      }
      assert.equal(oneDay,0);
      calendars.push({seed,year,firstDay:fmtDateShort(dateOf(satOf(0))),lastLeague:fmtDateShort(dateOf(satOf(40))),last,twoDays,oneDay});
    }
  }
  return calendars;
});
fs.writeFileSync(path.join(out,'checks.json'),JSON.stringify(results,null,2)+'\n');
process.exitCode=Object.values(results).every(x=>x.pass)?0:1;
