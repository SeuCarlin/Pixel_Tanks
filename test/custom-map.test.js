import test from 'node:test';
import assert from 'node:assert/strict';
import { validateMap, columns, themes } from '../shared/custom-map.js';
import { RoomManager } from '../server/rooms.js';
import { createGame } from '../server/game.js';

const sample = {name:'Arena',version:1,theme:'crystal',floor:Array.from({length:columns+1},(_,i)=>i%2?330:970),decks:[{x:32,y:180}]};
test('editor rejects invalid terrain and platform collisions',()=>{
  for(const fields of [{floor:[700]}, {floor:Array(129).fill(null)}, {theme:'skylands'}, {name:' '},
    {decks:[{x:32,y:350}]}, {decks:[{x:30,y:120},{x:31,y:160}]}, {decks:[{x:128,y:100}]}])
    assert.throws(()=>validateMap({...sample,...fields}));
  assert.deepEqual(validateMap({...sample,extra:true}),sample);
});
test('custom rooms scale safely, preserve platforms and isolate rematches',()=>{
  for(const count of [2,3,6,10]) for(const theme of themes) {
    const manager=new RoomManager();
    const {room}=manager.create({},{customMap:{...sample,theme},rules:{maxPlayers:count,botCount:count-2}});
    manager.join({},{code:room.code,nickname:'Guest'});
    assert.throws(()=>manager.rerollScenario(room.code,room.hostId));
    const game=createGame(room,true), terrain=game.terrain;
    assert.equal(terrain.type,theme);
    assert.equal(terrain.arenaWidth,manager.publicRoom(room).arenaWidth);
    assert.equal(terrain.floatingPlatforms[0].x,Math.round(28*terrain.arenaWidth/columns));
    assert.equal(new Set(game.players.map(p=>p.x)).size,count);
    for(const {x,y} of game.players){
      assert.ok(Number.isFinite(y));
      assert.equal(new Set(terrain.heights.slice(x-42,x+43)).size,1);
    }
    terrain.heights[0]=0;
    assert.equal(createGame(room,true).terrain.heights[0],970);
  }
});
test('campaign and tutorial never inherit a custom drawing',()=>{
  for(const special of [{campaign:1},{quickTraining:true},{debugMode:true}]) {
    const {room}=new RoomManager().create({},{...special,customMap:sample});
    assert.equal(room.rules.customMap,undefined);
  }
});
