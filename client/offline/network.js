// The standalone build runs the authoritative game in a dedicated browser worker.
import { readProfile, recordLocalMatch } from './profile.js';
export class GameNetwork extends EventTarget {
  constructor() { super(); this.socket = null; }
  connect() {
    if (this.worker) return;
    this.socket = { readyState: 0 };
    this.worker = new Worker(new URL('./local-engine.js', import.meta.url), { type: 'module' });
    const update = () => this.worker.postMessage({type:'LOCAL_PROFILE',profile:readProfile()});
    update();
    addEventListener('tank-profile',update);
    this.worker.onmessage = ({ data }) => {
      if (data.type === 'ROOM_STATE') this.hostId = data.payload.hostId;
      if (data.type === 'GAME_STATE' && data.payload.phase === 'finished') {
        try { recordLocalMatch(data.payload,this.hostId); }
        catch { this.emit('ERROR',{message:'Não foi possível salvar o progresso neste navegador.'}); }
      }
      if (data.type === 'LOCAL_READY') {
        this.socket.readyState = 1;
        this.emit('status', { online: true });
      } else this.emit(data.type, data.payload);
    };
    this.worker.onerror = () => {
      this.socket.readyState = 3;
      this.emit('status', { online: false });
      this.emit('ERROR', { message: 'Não foi possível iniciar a partida local. Recarregue a página.' });
    };
  }
  send(type, payload = {}) { if (this.socket?.readyState === 1) this.worker.postMessage({ type, payload }); }
  emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }
  on(type, handler) { this.addEventListener(type, (event) => handler(event.detail)); }
}
