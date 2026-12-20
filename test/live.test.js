import test from 'node:test';
import assert from 'node:assert/strict';
import {RoomManager} from '../server/rooms.js';
import {createGame} from '../server/game.js';

test('only active public matches appear, including full games, without seat credentials',()=>{
  const rooms=new RoomManager();
  for(const listed of [false,true]){
    const {room}=rooms.create({},{listed,rules:{botCount:1,maxPlayers:2}});
    room.game=createGame(room,true);
    assert.equal(rooms.liveRooms().length,0);
    room.game.phase='playing';
    assert.equal(rooms.liveRooms().length,Number(listed));
    if(listed){
      const [match]=rooms.liveRooms();
      assert.equal(match.alive,2);
      assert.equal(match.count,2);
      assert.ok(!JSON.stringify(match).includes(room.players[0].token));
      room.game.phase='finished';
      assert.equal(rooms.liveRooms().length,0);
    }
  }
});
test('spectator reconnect, expiry and host departure release viewer sockets',()=>{
  const ended=[], manager=new RoomManager({onBroadcastEnd:s=>ended.push(s)});
  const host={},viewer={},other={};
  const {room}=manager.create(host,{listed:true,rules:{botCount:1}});
  const {spectator}=manager.watch(viewer,{code:room.code});
  manager.disconnect(viewer);
  manager.watch(other,{code:room.code,token:spectator.token});
  manager.expireSeats(room,Date.now()+61000);
  assert.equal(room.spectators.length,1);
  manager.disconnect(other);
  manager.expireSeats(room,Date.now()+61000);
  assert.equal(room.spectators.length,0);
  manager.watch(other,{code:room.code});
  manager.leave(host);
  assert.deepEqual(ended,[other]);
  assert.equal(other.roomCode,null);
  assert.equal(other.isSpectator,false);
});
