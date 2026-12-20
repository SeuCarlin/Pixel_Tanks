import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chooseHostPort } from './host-launcher.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
try {
  const running = JSON.parse(await readFile(path.join(root,'host-config.json'),'utf8'));
  if (Number.isInteger(running.port) && running.port >= 1024 && running.port <= 65535) {
    const health = await fetch(`http://127.0.0.1:${running.port}/health`,{signal:AbortSignal.timeout(1200)});
    if (health.ok && (await health.json()).protocolVersion) { console.log(`Servidor ja ativo: ${running.publicUrl}\nLocal: http://localhost:${running.port}`); process.exit(0); }
  }
} catch {}
const binary = process.env.CLOUDFLARED_PATH || path.join(root, 'tools', 'cloudflared.exe');
if (!existsSync(binary)) throw new Error('Execute scripts/install-tunnel.ps1 primeiro.');
const named = Boolean(process.env.TUNNEL_TOKEN);
const fixedUrl = named ? new URL(process.env.TANKDOTS_PUBLIC_URL) : null;
if (named && (fixedUrl.protocol !== 'https:' || fixedUrl.username || fixedUrl.password || fixedUrl.pathname !== '/' || fixedUrl.search || fixedUrl.hash)) throw new Error('Informe a origem HTTPS em TANKDOTS_PUBLIC_URL.');
const port = await chooseHostPort(Number(process.env.PORT) || 3000, named);
const instance = randomUUID();
const serverEnv = {...process.env, PORT:String(port), TANKDOTS_INSTANCE:instance};
delete serverEnv.TUNNEL_TOKEN;
await writeFile(path.join(root,'host-config.json'),JSON.stringify({ publicUrl:null, port }));
const server = spawn(process.execPath, ['server/index.js'], { cwd:root, env:serverEnv, stdio:'inherit', windowsHide:true });
let tunnel, stopping = false;
const stop = () => { if (stopping) return; stopping=true; tunnel?.kill(); server.kill(); };
process.on('SIGINT', stop); process.on('SIGTERM', stop);
server.on('exit', code => { if (!stopping) { stop(); process.exitCode=code || 1; } });
server.on('error', error => { console.error(error.message); stop(); });
let ready = false;
for(let i=0;i<50;i++){try{const r=await fetch(`http://127.0.0.1:${port}/health`);if(r.ok){ready=true;break;}}catch{} await new Promise(r=>setTimeout(r,150));}
if (!ready) { stop(); throw new Error('Servidor local nao iniciou.'); }
tunnel = spawn(binary, named ? ['tunnel','--no-autoupdate','run'] : ['tunnel','--no-autoupdate','--protocol','http2','--url',`http://127.0.0.1:${port}`], {cwd:root,stdio:['ignore','pipe','pipe'],windowsHide:true});
let published = false, pending = '';
const log = async chunk => {
  const value=chunk.toString(); process.stdout.write(value); pending=(pending+value).slice(-12000);
  const url=named ? (/Registered tunnel connection/.test(pending) ? fixedUrl.origin : null) : pending.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/)?.[0];
  if (!url || published) return; published=true;
  console.log('Validando acesso externo...');
  let reachable = false;
  for (let attempt = 0; attempt < 24 && !stopping; attempt++) {
    try {
      const check = await fetch(url+'/health',{signal:AbortSignal.timeout(4000),redirect:'error'});
      if (check.ok && (await check.json()).instance === instance) { reachable=true; break; }
    } catch {}
    await new Promise(resolve=>setTimeout(resolve,2000));
  }
  if (stopping) return;
  if (!reachable) {
    console.error('Sem resposta externa. Verifique a rede e reinicie o servidor.');
    stop(); process.exitCode=1; return;
  }
  await mkdir(path.join(root,'output'),{recursive:true});
  await writeFile(path.join(root,'host-config.json'),JSON.stringify({publicUrl:url,port},null,2));
  await writeFile(path.join(root,'output','pc-server-url.txt'),url);
  console.log(`\nSERVIDOR ONLINE: ${url}\nPC: http://localhost:${port}\nContas salvas em data/accounts.json. Mantenha o PC e esta janela ligados. Ctrl+C encerra.\n`);
  if (!named && process.argv.includes('--publish-arena')) {
    try {
      const { publishArena } = await import('./arena-directory.mjs');
      await publishArena(url,instance);
      console.log('PORTAL: https://github.com/SeuCarlin/Pixel_Tanks/tree/arena-live');
    } catch (error) { console.error('Falha ao atualizar o portal. Use o link direto.',error.message); }
  }
};
tunnel.stdout.on('data',log); tunnel.stderr.on('data',log);
tunnel.on('error',error=>{console.error(error.message);stop();});
tunnel.on('exit',code=>{if(!stopping){console.error('Tunel encerrado. Reinicie INICIAR_ONLINE.bat.');stop();process.exitCode=code||1;}});
