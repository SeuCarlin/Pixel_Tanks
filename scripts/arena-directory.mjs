import { execFileSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const remote = 'https://github.com/SeuCarlin/Pixel_Tanks.git';
const branch = 'arena-live';

export async function publishArena(url, instance) {
  if (!/^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(url)) throw Error('Túnel temporário inválido.');
  const cwd = await mkdtemp(path.join(tmpdir(),'tankdots-live-'));
  const git = (...args) => execFileSync('git',args,{cwd,encoding:'utf8',windowsHide:true,timeout:30000,
    env:{...process.env,GIT_TERMINAL_PROMPT:'0',GCM_INTERACTIVE:'Never'}});
  try {
    git('init','-q','-b',branch);
    if (git('ls-remote','--heads',remote,branch).trim()) {
      git('fetch','--quiet','--depth=1',remote,branch);
      git('checkout','-q','-B',branch,'FETCH_HEAD');
    }
    await writeFile(path.join(cwd,'arena.json'),JSON.stringify({url,instance})+'\n');
    await writeFile(path.join(cwd,'README.md'),[
      '# TankDots Wars','', '[▶ Jogar no servidor do SeuCarlin]('+url+')','',
      'Este é o último endereço anunciado. O servidor só funciona com o PC do anfitrião ligado. Se não abrir, atualize esta página ou jogue [no itch.io](https://seucarlin.itch.io/tank-dot-arena).',
      '', 'Atualizado em '+new Date().toISOString()
    ].join('\n'));
    git('add','--','arena.json','README.md');
    git('-c','user.name=TankDots','-c','user.email=SeuCarlin@users.noreply.github.com','commit','-q','-m','Atualiza endereço público da arena');
    git('push',remote,'HEAD:refs/heads/'+branch);
  } finally {
    await rm(cwd,{recursive:true,force:true,maxRetries:3});
  }
}
