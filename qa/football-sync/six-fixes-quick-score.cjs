// 日历排查选项：保留真实日结和赛果处理，以固定规则生成比分，跳过动画与逐回合比赛引擎。
const actualRun=runMatchSteps;
global.runMatchSteps=function*(match){
  if(match.userSide>=0)return yield* actualRun(match);
  if(match.done)return match;
  const chance=match.national ? .5 : .5+(C(match.h).rep-C(match.a).rep)/200;
  const draw=rnd();
  match.score=draw<.22?[1,1]:draw<.22+chance*.78?[2,1]:[0,2];
  for(const team of match.teams)for(const player of team.men)player.mins=90;
  match.t=90;
  if(match.knockout&&(match.score[0]+(match.aggBase?.[0]||0)===match.score[1]+(match.aggBase?.[1]||0))){
    if(match.rules.tieBreak==='seed')match.ruleDecision={reason:'seed',winner:match.rules.seedSide===1?match.a:match.h};
    else match.pens=[4,3];
  }
  match.done=true;
  return match;
};
