import test from 'node:test';
import assert from 'node:assert/strict';
import { creditDaily, dailyState } from '../shared/daily.js';
import { RoomManager } from '../server/rooms.js';
import { createGame, fire } from '../server/game.js';

test('daily missions pay once, accumulate and rotate at midnight UTC-3',()=>{
  const time=Date.parse('2026-12-20T02:59:59Z');
  const account={}, rewards={dots:0};
  const goals=dailyState(account,time).goals;
  const metrics=Object.fromEntries(goals.map(g=>[g.id,g.target]));
  creditDaily(account,metrics,true,rewards,time);
  creditDaily(account,metrics,true,rewards,time);
  const expected=goals.reduce((n,g)=>n+g.bonus,0);
  assert.equal(rewards.dots,expected);
  creditDaily(account,metrics,true,rewards,time);
  assert.equal(rewards.dots,expected);
  assert.ok(dailyState(account,time+1000).goals.every(g=>!g.current));
  assert.notDeepEqual(dailyState(account,time+1000).goals.map(g=>g.id),goals.map(g=>g.id));
});
test('flags survive creation and joining without changing teams or granting arbitrary fields',()=>{
  const manager=new RoomManager();
  const {room}=manager.create({},{nickname:'Host',pennant:'frost',rules:{gameMode:'teams'}});
  manager.join({},{code:room.code,nickname:'Friend',pennant:'pulse'});
  manager.join({},{code:room.code,nickname:'Other',pennant:'unknown'});
  const game=createGame(room,true);
  assert.deepEqual(game.players.map(p=>p.pennant),['frost','pulse','none']);
  assert.equal(game.players[0].color,game.players[2].color);
});
for (const weapon of ['fanBurst','pulseMine']) test(weapon+' fires with its own balance and spends a single charge',()=>{
  const {room}=new RoomManager().create({},{rules:{botCount:1,mapType:'flat',seed:'garage',mines:false}});
  const game=room.game=createGame(room,true);
  game.phase='playing';game.roundNumber=2;game.wind=0;
  game.terrain.heights.fill(700);game.terrain.floatingPlatforms=[];game.objects=[];game.powerups=[];
  const player=game.players[game.turnIndex];
  player.x=500;player.y=691;player.arsenal=[weapon];player.ammo[weapon]=1;
  const shots=fire(room,player.id,{angle:30,power:145,direction:1,weapon});
  assert.equal(player.ammo[weapon],0);
  assert.equal(shots.length,weapon==='fanBurst'?5:1);
  assert.equal(new Set(shots.map(s=>s.impact.x)).size,shots.length);
  if(weapon==='pulseMine'){
    assert.ok(game.terrain.heights.every(y=>y===700));
    assert.ok(shots[0].path.some(p=>p.fuse));
  }
});
