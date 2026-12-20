import assert from 'node:assert/strict';
import { once } from 'node:events';
import WebSocket from 'ws';
const origin=process.argv[2];if(!origin)throw new Error('Pass the public HTTPS server URL');
assert.equal((await fetch(`${origin}/health`)).status,200);
assert.equal((await fetch(`${origin}/api/account/me`)).status,401);
const wait=(socket,type)=>new Promise((resolve,reject)=>{const timeout=setTimeout(()=>{socket.off('message',read);reject(new Error(`Missing ${type}`));},15000);function read(raw){const message=JSON.parse(raw);if(message.type===type){clearTimeout(timeout);socket.off('message',read);resolve(message.payload);}}socket.on('message',read);});
const sockets=[];
try{
  for(let i=0;i<2;i++){const socket=new WebSocket(origin.replace(/^http/,'ws'));sockets.push(socket);const welcome=wait(socket,'WELCOME');await once(socket,'open');await welcome;}
  const first=wait(sockets[0],'ROOM_STATE');sockets[0].send(JSON.stringify({type:'CREATE_ROOM',payload:{nickname:'Teste rede 1',rules:{maxPlayers:2,botCount:0}}}));const room=await first;
  assert.equal(room.players[0].classOffer.length,4);
  const listing=await fetch(origin+'/api/arena');
  assert.equal(listing.headers.get('access-control-allow-origin'),'*');
  const {open,live}=await listing.json();
  assert.ok(![...open,...live].some(entry=>entry.code===room.code));
  const qr=await fetch(origin+'/invite-qr?link='+encodeURIComponent(origin+'/?watch='+room.code));
  assert.equal(qr.status,200);
  const second=wait(sockets[1],'ROOM_STATE');sockets[1].send(JSON.stringify({type:'JOIN_ROOM',payload:{nickname:'Teste rede 2',code:room.code}}));
  assert.equal((await second).players.length,2);
  const pong=wait(sockets[1],'PONG');sockets[1].send(JSON.stringify({type:'PING'}));await pong;
  const viewer = new WebSocket(origin.replace(/^http/,'ws'));
  sockets.push(viewer);
  await wait(viewer,'WELCOME');
  const watched = wait(viewer,'ROOM_STATE');
  viewer.send(JSON.stringify({type:'WATCH_ROOM',payload:{code:room.code,nickname:'Visitante QA'}}));
  assert.equal((await watched).spectatorCount,1);
  const blocked = wait(viewer,'ERROR');
  viewer.send(JSON.stringify({type:'PASS_TURN'}));
  assert.match((await blocked).message,/Espectadores/);
  const ended = wait(viewer,'BROADCAST_END');
  for (const socket of sockets.slice(0,2)) socket.send(JSON.stringify({type:'LEAVE_ROOM'}));
  await ended;
  assert.equal((await (await fetch(origin+'/api/live')).json()).some(match=>match.code===room.code),false);
  console.log('HTTPS, login, two players, spectator permissions and broadcast shutdown verified.');
}finally{for(const socket of sockets)socket.close();}
