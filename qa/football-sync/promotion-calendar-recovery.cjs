const assert=require('node:assert/strict');
const path=require('node:path');

process.env.FMFILE ||= path.resolve(__dirname,'../../执掌绿茵.html');
require('./shim.cjs');

newWorld(4242,'Manchester City');
SAVE_PAUSED=true;
WORLD.season=2030;
buildSeason();

const playoff=WORLD.playoffs.find(p=>p.rules.fmt==='kor');
const playoffIndex=WORLD.playoffs.indexOf(playoff);
const leagueEnd=satOf(LEAGUE_LAST_WEEK);
for(const f of WORLD.fixtures){
  if(f.comp==='L'&&[lgIndex(playoff.nation,0),lgIndex(playoff.nation,1)].includes(f.lg))f.played=true;
}

function recordHomeWin(f){
  f.played=true;
  f.hg=2;
  f.ag=0;
}

poStart(playoff,playoffIndex,leagueEnd);
const [firstRound]=poLegs(playoffIndex,0,0);
recordHomeWin(firstRound);
assert(promotionResolve(playoff,playoffIndex,firstRound.day));

const [secondRound]=poLegs(playoffIndex,1,0);
secondRound.day=SEASON_DAYS-5;
playoff.rounds[1].ties[0].days=[secondRound.day];
recordHomeWin(secondRound);
const previousFixtures=JSON.stringify([firstRound,secondRound]);

// 就像旧档停在季末时一样，两轮已有比分，决胜轮尚未安排。
WORLD.day=SEASON_DAYS-1;
playoff.calendarError='本赛季剩余日期不足，已暂停结算';
playoffsDayEnd(WORLD.day-1);
const finals=[poLegs(playoffIndex,2,0),poLegs(playoffIndex,2,1)];
assert.equal(playoff.calendarError,undefined);
assert.deepEqual(finals.map(legs=>legs.length),[2,2]);
assert(finals.every(([first,last])=>first.day>=WORLD.day&&last.day-first.day>=MIN_REST_DAYS+1));
assert.equal(seasonDayLimit(),Math.max(...finals.flat().map(f=>f.day))+1);
assert.equal(JSON.stringify([firstRound,secondRound]),previousFixtures);

// 错过次回合时，只重排未开打的比赛，再按实际比分结算。
for(const [first] of finals)recordHomeWin(first);
const firstLegFixtures=JSON.stringify(finals.map(([first])=>first));
WORLD.day=Math.max(...finals.map(([,last])=>last.day))+1;
repairPromotionCalendar();
assert.equal(JSON.stringify(finals.map(([first])=>first)),firstLegFixtures);
assert(finals.every(([,last])=>last.day>WORLD.day&&last.day<seasonDayLimit()));
for(const [,last] of finals){
  last.played=true;
  last.hg=0;
  last.ag=1;
}
assert(promotionResolve(playoff,playoffIndex,seasonDayLimit()-1));
assert.equal(promotionResultValid(playoff),null);
assert.equal(JSON.stringify([firstRound,secondRound]),previousFixtures);

clearTimeout(SAVE_TIMER);
console.log('PASS K2 late playoff scheduling, missing date repair and settlement');
