const tasks = [
  ['shots', 'Dispare 8 projéteis', 8, 45],
  ['damage', 'Cause 180 de dano', 180, 75],
  ['destruction', 'Some 350 pontos de destruição', 350, 65],
  ['arsenalUses', 'Use o arsenal 4 vezes', 4, 60],
  ['wins', 'Vença 2 partidas', 2, 100],
  ['kills', 'Elimine 2 tanques', 2, 85]
];
export const pennants = {none:'Sem bandeira', solar:'Sol nascente', frost:'Gelo polar', pulse:'Pulso neon'};

export function dailyState(account, now = Date.now()) {
  const day = Math.floor((now - 3*3600000)/86400000);
  const values = account.daily?.day === day ? account.daily.values : {};
  const goals = [0,1,2].map(i=>{
    const [id,label,target,bonus] = tasks[i*2+((day >> i)&1)];
    return {id,label,target,bonus,current:values[id] || 0};
  });
  return {day,goals};
}

export function creditDaily(account, metrics, won, rewards, now = Date.now()) {
  const {day,goals} = dailyState(account,now);
  const values = {};
  for (const {id,current,target,bonus} of goals) {
    const amount = id==='wins' ? Number(won) : Math.max(0,Math.floor(metrics[id] || 0));
    values[id] = Math.min(target,current+amount);
    if (current < target && values[id] === target) {
      rewards.dailyBonus = (rewards.dailyBonus || 0)+bonus;
      rewards.dots += bonus;
    }
  }
  account.daily = {day,values};
}
