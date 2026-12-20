import { BIOMES } from './shared/biomes.js';
import { PROTOCOL_VERSION } from './shared/protocol.js';

async function findArena(signal) {
  const directory = 'https://raw.githubusercontent.com/SeuCarlin/Pixel_Tanks/refs/heads/arena-live/arena.json';
  const options = {signal, cache:'no-store', credentials:'omit', redirect:'error'};
  const response = await fetch(directory + '?t=' + Date.now(), options);
  if (!response.ok) throw Error('directory');
  const {url,instance} = await response.json();
  if (!/^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(url) || !instance) throw Error('address');
  const health = await fetch(url + '/health', options);
  if (!health.ok) throw Error('offline');
  const status = await health.json();
  if (!status.ok || status.instance !== instance || status.protocolVersion !== PROTOCOL_VERSION) throw Error('version');
  return {url,instance};
}

function renderMatches(panel, url, {open,live}) {
  panel.replaceChildren();
  for (const [key, rows] of [['room',open],['watch',live]]) {
    for (const entry of rows) {
      if (!/^[A-F0-9]{6}$/.test(entry.code)) continue;
      const link = document.createElement('a');
      link.href = url+'/?'+key+'='+entry.code;
      link.className = 'arena-preview '+key;
      const name = document.createElement('b'), meta = document.createElement('small');
      name.textContent = entry.name;
      const biome = BIOMES[entry.map]?.name || 'Arena';
      meta.textContent = biome+' · '+(key==='room'
        ? entry.count+'/'+entry.capacity+' vagas ocupadas'
        : (entry.paused?'Pausa':'Rodada '+entry.round)+' · '+entry.alive+' vivos');
      const action = document.createElement('strong');
      action.textContent = key==='room' ? 'ENTRAR →' : '◉ ASSISTIR';
      link.append(name,meta,action);
      panel.append(link);
    }
  }
}

function install() {
  const button = document.querySelector('#accountButton'); button.textContent = 'ONLINE • LOGIN E CARTAS';
  let configured = '';
  fetch(new URL('./online-server.json', import.meta.url)).then(r=>r.json()).then(value=>{configured=value.url||'';}).catch(()=>{});
  button.onclick = () => {
    const modal = document.createElement('div'); modal.className = 'tutorial-modal';
    modal.innerHTML = '<section class="panel online-connect"><h2>JOGAR ONLINE</h2>    <div class="official-arena">      <strong>ARENA OFICIAL • SEUCARLIN</strong>      <span aria-live="polite" data-status></span>      <button class="primary" data-official></button>    </div>    <p>Para jogar em outro servidor, cole o convite abaixo. Cada servidor tem sua própria coleção.</p><form><label>ENDEREÇO OU LINK DA SALA<input type="url" required placeholder="https://seu-servidor.trycloudflare.com" aria-label="Endereço do servidor"></label><button class="primary">CONECTAR AO SERVIDOR</button></form><button class="secondary" data-cancel>VOLTAR</button><p role="status"></p></section>';
    modal.setAttribute('role', 'dialog'); modal.setAttribute('aria-modal', 'true'); modal.setAttribute('aria-label', 'Jogar online ou hospedar');
    modal.querySelector('h2').textContent = 'JOGAR COM AMIGOS';
    modal.querySelector('section').insertAdjacentHTML('beforeend', `<details class="online-host-guide"><summary>QUERO HOSPEDAR NO MEU PC</summary><ol><li>Na página do jogo no itch.io, baixe <b>TankDots — Servidor Windows</b> e extraia o ZIP inteiro para uma pasta.</li><li>Abra <b>INICIAR_ONLINE.bat</b>. Não precisa instalar Node.js nem abrir portas no roteador. Na primeira execução, o iniciador baixa o túnel oficial.</li><li>Copie o endereço HTTPS que aparece na janela. Abra esse endereço, crie uma sala e envie aos amigos o endereço e o código da sala.</li><li>Seus amigos colam o endereço no campo acima, entram no servidor e usam o código em <b>ENTRAR</b>.</li></ol><p>Mantenha o PC ligado, conectado à internet e a janela aberta. O endereço muda ao reiniciar o túnel. Contas, conquistas e cartas pertencem a cada servidor; não são transferidas automaticamente entre PCs. Guarde a pasta <b>data</b> ao atualizar o servidor.</p><a href="https://seucarlin.itch.io/tank-dot-arena#download" target="_blank" rel="noopener noreferrer">ABRIR DOWNLOADS NO ITCH.IO ↗</a></details><p class="online-help-note">O itch.io mantém o modo local. Para jogar pela internet, todos devem acessar o mesmo servidor. O anfitrião pode ser você ou qualquer amigo com o pacote de servidor Windows.</p>`);
    const input = modal.querySelector('input'); input.value = localStorage.getItem('tankOnlineServer') || configured;
    const official = modal.querySelector('[data-official]');
    const status = modal.querySelector('[data-status]');
    const panel = document.createElement('div');
    panel.className = 'arena-preview-list';
    const refresh = document.createElement('button');
    refresh.className = 'secondary';
    refresh.textContent = '↻ ATUALIZAR PARTIDAS';
    refresh.onclick = check;
    official.after(panel,refresh);
    let request;
    async function check() {
      panel.replaceChildren();
      refresh.hidden = true;
      request = new AbortController();
      const timeout = setTimeout(() => request.abort(), 9000);
      official.disabled = true;
      official.textContent = 'VERIFICANDO CONEXÃO…';
      status.textContent = 'Buscando o servidor do anfitrião.';
      try {
        const {url,instance} = await findArena(request.signal);
        status.textContent = '● ONLINE • Entre e busque salas abertas ou crie a sua.';
        official.textContent = 'ENTRAR NA ARENA →';
        official.onclick = () => location.assign(url);
        official.disabled = false;
        try {
          const response = await fetch(url+'/api/arena',{signal:request.signal,cache:'no-store',credentials:'omit',redirect:'error'});
          if (!response.ok) throw Error();
          const data = await response.json();
          if (data.instance !== instance || !Array.isArray(data.open) || !Array.isArray(data.live)) throw Error();
          renderMatches(panel,url,data);
          status.textContent = data.open.length || data.live.length
            ? '● ONLINE • Salas abertas: '+data.open.length+' · Ao vivo: '+data.live.length
            : '● ONLINE • Nenhuma partida pública agora. Entre para criar a sua.';
        } catch {
          status.textContent = '● ONLINE • Lista indisponível. Entre para buscar partidas.';
        }
        refresh.hidden = false;
      } catch {
        status.textContent = 'Arena indisponível. Tente novamente, use um convite ou jogue localmente.';
        official.textContent = 'TENTAR NOVAMENTE';
        official.onclick = check;
      } finally {
        clearTimeout(timeout);
        official.disabled = false;
      }
    }
    check();
    modal.querySelector('[data-cancel]').onclick = () => { request.abort(); modal.remove(); };
    modal.querySelector('form').onsubmit = event => { event.preventDefault(); try { const url = new URL(input.value); if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost','127.0.0.1'].includes(url.hostname))) throw new Error('Use um endereço HTTPS.'); localStorage.setItem('tankOnlineServer',url.origin); const key = url.searchParams.has('watch') ? 'watch' : 'room'; const room = url.searchParams.get(key)?.toUpperCase();
      const target = new URL(url.origin);
      if (room && /^[A-F0-9]{6}$/.test(room)) target.searchParams.set(key,room);
      location.assign(target.href); } catch(error){modal.querySelector('[role="status"]').textContent=error.message;} };
    document.body.append(modal); modal.querySelector('[data-cancel]').focus({preventScroll:true});
  };
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install); else install();
