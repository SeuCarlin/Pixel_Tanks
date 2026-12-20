import { creditDaily } from '../../shared/daily.js';
import { creditMission } from '../../shared/campaign.js';
import { progressionState, matchRewards } from '../../shared/progression.js';

const key = 'tankdots.device.v1';
export function readProfile() {
  try { return JSON.parse(localStorage.getItem(key)) || {}; }
  catch { return {}; }
}
function save(profile) {
  localStorage.setItem(key, JSON.stringify(profile));
  dispatchEvent(new Event('tank-profile'));
}
export const localAccountUI = {
  local: true,
  token: () => null,
  profile: () => ({ username:'Local', progression:progressionState(readProfile()) }),
  refresh() { return this.profile(); },
  show: () => document.querySelector('#accountButton').click(),
  purchase(id) {
    const account = readProfile(), state = progressionState(account);
    const card = state.cards.find(c => c.id === id);
    if (!card || card.owned || state.balance < card.price) throw new Error('Confira seu saldo e sua coleção.');
    account.progression = { xp: state.xp, balance: state.balance-card.price, owned: [...state.owned,id] };
    save(account);
  }
};
export function recordLocalMatch(game,hostId) {
  if (game.freePlay || game.training || game.debugMode || game.variant === 'chaos' || !game.matchAwards?.matchId) return;
  const entry = game.matchAwards.players.find(p => p.playerId === hostId);
  if (!entry) return;
  const account = readProfile();
  if (account.lastMatch === game.matchAwards.matchId) { entry.rewards = account.lastRewards; return; }
  const player = game.players.find(p => p.id === hostId);
  const won = game.winner === hostId || Boolean(game.winningTeam && player?.team === game.winningTeam);
  const state = progressionState(account);
  const totals = account.totals ||= {};
  totals.matches = (totals.matches || 0)+1;
  totals.wins = (totals.wins || 0)+Number(won);
  for (const [metric,value] of Object.entries(entry.metrics)) {
    if (Number.isFinite(value)) totals[metric] = (totals[metric] || 0) + value;
    else if (metric === 'arsenal') {
      totals.arsenal ||= {};
      for (const [type,count] of Object.entries(value)) totals.arsenal[type] = (totals.arsenal[type] || 0) + count;
    }
  }
  const rewards = matchRewards(entry.metrics,won);
  creditDaily(account, entry.metrics, won, rewards);
  creditMission(account, game.campaign, won, rewards);
  account.lastMatch = game.matchAwards.matchId;
  account.lastRewards = rewards;
  account.progression = {xp:state.xp+rewards.xp,balance:state.balance+rewards.dots,owned:state.owned};
  account.progression.owned = progressionState(account).owned;
  save(account);
  entry.rewards = rewards;
}
