import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { RoomManager } from '../server/rooms.js';
import { createGame, publicGame } from '../server/game.js';
import { AccountStore } from '../server/accounts.js';
import { missions } from '../shared/campaign.js';
import { progressionState } from '../shared/progression.js';
import { recordLocalMatch, readProfile } from '../client/offline/profile.js';

test('campaign enforces ordered missions, solo seats, map and one-time rewards across restarts', t => {
  const dir = mkdtempSync(join(tmpdir(),'arena-test-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const file = join(dir,'accounts.json');
  const store = new AccountStore(file);
  const {token} = store.register('Piloto','Only-for-tests-123');
  const account = store.accountForToken(token);
  const rooms = new RoomManager({collectionFor:()=>progressionState(account)});
  for (const stage of [0,2,7,1.5,'1']) assert.throws(()=>rooms.create({},{campaign:stage}));
  for (const [i,mission] of missions.entries()) {
    const {room} = rooms.create({},{campaign:i+1,accountId:account.id,listed:true,debugMode:true,rules:{botCount:0}});
    assert.equal(room.listed,false);
    assert.equal(room.rules.mapType,mission.mapType);
    assert.throws(()=>rooms.join({},{code:room.code}));
    assert.throws(()=>rooms.rerollScenario(room.code,room.hostId));
    room.game = createGame(room,true);
    assert.equal(publicGame(room.game,room.hostId).campaign,i+1);
    assert.equal(room.game.players.length,mission.botCount+1);
    const record = label => {
      const entry = {playerId:room.hostId,metrics:{},medals:[]};
      store.recordMatch(room,{matchId:i+label,players:[entry]});
      return entry.rewards;
    };
    assert.equal(record('loss').campaignBonus,undefined);
    room.game.winner=room.hostId;
    if(room.game.mode==='coop') room.game.winningTeam='humans';
    room.game.freePlay=true;
    assert.equal(record('free'),undefined);
    room.game.freePlay=false;
    assert.equal(record('win').dots,100+mission.bonus);
    assert.equal(record('repeat').dots,100);
    assert.equal(new AccountStore(file).accountForToken(token).campaign,i+1);
  }
});
test('offline first victory credits device collection and does not duplicate bonus',()=>{
  const data=new Map();
  globalThis.localStorage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
  globalThis.dispatchEvent=()=>{};
  const game={campaign:1,players:[{id:'p'}],winner:'p',matchAwards:{matchId:'a',players:[{playerId:'p',metrics:{}}]}};
  recordLocalMatch(game,'p');
  assert.equal(readProfile().campaign,1);
  game.matchAwards.matchId='b';
  recordLocalMatch(game,'p');
  assert.equal(readProfile().progression.balance,275);
});
