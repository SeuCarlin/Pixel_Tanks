import test from 'node:test';
import assert from 'node:assert/strict';
import { RoomManager } from '../server/rooms.js';
import { createGame, nextTurn, conductLakeShock, chooseClassEvolution, chooseBotTarget } from '../server/game.js';
import { recordLocalMatch, readProfile, localAccountUI } from '../client/offline/profile.js';

function arena(gameMode='ffa') {
  const rooms = new RoomManager(), socket = {};
  const {room,token} = rooms.create(socket,{listed:true,rules:{gameMode,botCount:1,maxPlayers:4,mapType:'plains',enabledEvents:[]}});
  return {rooms,room,token,socket};
}
test('listed lobby, live tank recovery and expiration do not expose or duplicate seats',()=>{
  const {rooms,room,token,socket}=arena();
  rooms.create({},{});
  assert.equal(rooms.openRooms().length,1);
  assert.ok(!JSON.stringify(rooms.openRooms()).includes(token));
  rooms.disconnect(socket);
  assert.equal(rooms.openRooms().length,0);
  const next={}; rooms.join(next,{code:room.code,token});
  room.game=createGame(room,true);
  rooms.disconnect(next);
  const restored={};rooms.join(restored,{code:room.code,token});
  assert.equal(restored.playerId,socket.playerId);
  assert.equal(room.game.players[0].isBot,false);
  assert.equal(room.game.players[0].connected,true);
  rooms.disconnect(restored);
  assert.equal(rooms.expireSeats(room,room.players[0].disconnectedAt+59999),false);
  assert.equal(rooms.expireSeats(room,room.players[0].disconnectedAt+60000),true);
  assert.equal(rooms.rooms.has(room.code),false);
});
test('boss scales with team, chaos rolls a charged bonus, specialty cannot be repeated',()=>{
  const {room,rooms}=arena('boss'); rooms.join({},{code:room.code});
  room.game=createGame(room,true);
  assert.equal(room.game.mode,'coop');
  assert.equal(room.game.players.find(p=>p.boss).maxHealth,520);
  const chaos=arena('chaos').room; chaos.game=createGame(chaos,true);chaos.game.phase='playing';
  nextTurn(chaos);
  const active=chaos.game.players[chaos.game.turnIndex];
  assert.ok(active.ammo[active.chaosWeapon]>0);
  const human=chaos.game.players[0];human.pendingClassEvolutions=2;
  chooseClassEvolution(chaos,human.id,'specialty');
  assert.throws(()=>chooseClassEvolution(chaos,human.id,'specialty'));
});
test('water shock respects ice, separate basins, shield and protected teammates',()=>{
  const source={id:'a',team:'humans'};
  const players=[120,125,130,380].map((x,i)=>({x,y:95,id:i,team:i===1?'humans':'bots',alive:true,health:100,shieldCharges:i===2?1:0}));
  const game={mode:'coop',players,roundNumber:1,terrain:{heights:Array(500).fill(150)},waterZones:[{x:120,surfaceY:70,radius:90},{x:380,surfaceY:70,radius:90}]};
  conductLakeShock(game,{x:100,y:80},source);
  assert.deepEqual(players.map(p=>p.health),[80,100,93,100]);
  game.waterZones[0].frozenUntilRound=2;
  conductLakeShock(game,{x:100,y:80},source);
  assert.equal(players[0].health,80);
  assert.equal(chooseBotTarget(game,{id:'b',x:30,personality:'vengeful',lastDamageSourceId:3},players).id,3);
});
test('device profile persists one reward per completed match, purchases and excludes free play',()=>{
  const store=new Map([['tankdots.device.v1',JSON.stringify({progression:{xp:0,balance:2400,owned:[]}})]]);
  globalThis.localStorage={getItem:key=>store.get(key),setItem:(key,value)=>store.set(key,value)};
  globalThis.dispatchEvent=()=>{};
  const game={winner:'p',players:[{id:'p'}],matchAwards:{matchId:'match',players:[{playerId:'p',metrics:{damage:2000,shots:2,destruction:2000}}]}};
  recordLocalMatch(game,'p');recordLocalMatch(game,'p');
  assert.equal(readProfile().totals.matches,1);
  const card=localAccountUI.profile().progression.cards.find(c=>!c.owned && c.price<=localAccountUI.profile().progression.balance);
  assert.ok(card);
  const balance=readProfile().progression.balance;
  localAccountUI.purchase(card.id);
  assert.equal(readProfile().progression.balance,balance-card.price);
  assert.throws(()=>localAccountUI.purchase(card.id));
  game.freePlay=true;game.matchAwards.matchId='other';recordLocalMatch(game,'p');
  assert.equal(readProfile().totals.matches,1);
});
