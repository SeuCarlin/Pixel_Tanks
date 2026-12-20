export const missions = [
  { name:'Primeiro contato', goal:'Vença o duelo nas planícies.', mapType:'plains', gameMode:'ffa', botCount:1, botDifficulty:'easy', art:'marker-bomb-card-v1', bonus:75 },
  { name:'Terra de ninguém', goal:'Vença a disputa pela colina no cânion.', mapType:'canyon', gameMode:'hill', botCount:2, botDifficulty:'easy', art:'carga-sismica-card-v2', bonus:100 },
  { name:'Maré vermelha', goal:'Sobreviva à lava nas ilhas contra dois rivais.', mapType:'islands', gameMode:'survival', botCount:2, botDifficulty:'normal', art:'event-flood-v1', bonus:125 },
  { name:'Fogo cruzado', goal:'Enfrente dois bots aliados nas plataformas.', mapType:'platforms', gameMode:'coop', botCount:2, botDifficulty:'normal', art:'flying-hunter-card-v2', bonus:150 },
  { name:'Olho da tormenta', goal:'Vença três rivais na tempestade.', mapType:'storm', gameMode:'ffa', botCount:3, botDifficulty:'hard', art:'arsenal-tesla-orb', bonus:200 },
  { name:'Queda do Titã', goal:'Destrua o Titã na fortaleza tecnológica.', mapType:'technology', gameMode:'boss', botCount:1, botDifficulty:'hard', art:'mega-canhao-card-v2', bonus:300 }
];

export function campaignRules(stage, completed) {
  if (!Number.isInteger(stage) || stage < 1 || stage > missions.length || stage > completed + 1)
    throw Error('Conclua a missão anterior para avançar.');
  const {mapType, gameMode, botCount, botDifficulty} = missions[stage-1];
  return {mapType,gameMode,botCount,botDifficulty,maxPlayers:botCount+1,seed:710000+stage,
    roundLimit:20,turnSeconds:60,health:150,mines:stage>1,enabledEvents:stage===1?[]:undefined};
}

// The profile, not the individual match, owns the first-clear bonus.
export function creditMission(account, stage, won, rewards) {
  if (!won || !Number.isInteger(stage) || !missions[stage-1] || stage !== (account.campaign || 0)+1) return;
  account.campaign = stage;
  rewards.campaignBonus = missions[stage-1].bonus;
  rewards.dots += rewards.campaignBonus;
}
