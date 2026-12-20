import { columns, halfDeck, themes, validateMap } from '/shared/custom-map.js';
import { BIOMES } from '/shared/biomes.js';

export function installMapEditor(toast) {
  const $ = selector => document.querySelector(selector);
  const dialog = $('#mapStudio'), start = $('#mapEditorStart'), canvas = $('#mapSurface');
  const title = $('#mapTitle'), theme = $('#mapTheme'), library = $('#mapLibrary');
  const ctx = canvas.getContext('2d'), history = [], key = 'tankdots.maps.v1';
  const hills = () => Array.from({length:columns+1},(_,i)=>Math.round(700-120*Math.cos(i*Math.PI/32)));
  let draft = {version:1,name:'Minha arena',theme:'plains',floor:hills(),decks:[]};
  let selected = null, tool = 'draw', last = null, maps = [];
  const say = text => { $('#mapMessage').textContent = text; };
  for (const id of themes) theme.add(new Option(BIOMES[id].name,id));
  function draw() {
    const {sky,soil,surface} = BIOMES[draft.theme];
    const gradient = ctx.createLinearGradient(0,0,0,324);
    sky.forEach((color,i)=>gradient.addColorStop(i,color));
    ctx.fillStyle = gradient;
    ctx.fillRect(0,0,1024,324);
    ctx.fillStyle = '#ffffff38';
    for(let i=0;i<1024;i+=16) for(let j=0;j<324;j+=16) ctx.fillRect(i,j,2,2);
    for(let i=0;i<1024;i+=4) {
      const x = i/8, k = Math.floor(x), t = x-k;
      const y = Math.round((draft.floor[k]*(1-t)+draft.floor[k+1]*t)*.3);
      ctx.fillStyle = soil[4]; ctx.fillRect(i,y,4,324-y);
      ctx.fillStyle = soil[1]; ctx.fillRect(i,y,4,12+(i*17%13));
      ctx.fillStyle = surface; ctx.fillRect(i,y,4,4);
    }
    for(const {x,y} of draft.decks) {
      ctx.fillStyle='#091423';ctx.fillRect((x-halfDeck)*8,y*.3,16*halfDeck,10);
      ctx.fillStyle='#caff31';ctx.fillRect((x-halfDeck)*8,y*.3,16*halfDeck,3);
      ctx.fillStyle='#8199ab';
      for(let i=-3;i<4;i++) ctx.fillRect((x+i)*8,y*.3+5,4,3);
    }
    $('#mapUndo').disabled = !history.length;
  }
  function remember() {
    history.push(structuredClone(draft));
    if(history.length>40) history.shift();
  }
  function load(map) {
    draft = structuredClone(map);
    title.value = draft.name; theme.value = draft.theme;
    draw();
  }
  function attempt(fn) {
    try { fn(); } catch(error) { say(error.message); }
  }
  function refresh() {
    library.replaceChildren(new Option('Abrir mapa…',''));
    maps.forEach((m,i)=>library.add(new Option(m.name,String(i))));
  }
  function clear() {
    selected = null;
    start.textContent = '✎ EDITOR DE MAPAS';
    $('#createForm [name=mapType]').disabled = false;
  }
  start.onclick = () => {
    try { maps = JSON.parse(localStorage.getItem(key)||'[]').map(validateMap); }
    catch { maps = []; }
    $('#mapShare').hidden=true; refresh(); history.length=0; load(selected || draft);
    dialog.showModal(); dialog.scrollTop=0;
    dialog.querySelector('[data-tool='+tool+']').click();
  };
  dialog.querySelector('[data-close]').onclick = () => dialog.close();
  library.onchange = () => {
    if(library.value==='') return;
    remember(); load(maps[Number(library.value)]); say('Mapa carregado. Aplique para jogar.');
  };
  theme.onchange = () => { remember(); draft.theme=theme.value; draw(); };
  title.oninput = () => { draft.name=title.value; };
  for(const button of dialog.querySelectorAll('[data-tool]')) button.onclick = () => {
    tool=button.dataset.tool;
    for(const item of dialog.querySelectorAll('[data-tool]')) item.setAttribute('aria-pressed',String(item===button));
    say({draw:'Arraste para traçar o solo. As bases dos tanques são niveladas na partida.',
      smooth:'Passe sobre uma encosta para suavizar.',deck:'Toque acima do solo para criar uma plataforma. Máximo: 12.',
      erase:'Toque na plataforma que deseja remover.'}[tool]);
  };
  function stroke(event) {
    const bounds = canvas.getBoundingClientRect();
    const x=Math.max(0,Math.min(columns,Math.round((event.clientX-bounds.left)*columns/bounds.width)));
    const y=Math.round((event.clientY-bounds.top)*1080/bounds.height);
    if(tool==='deck') {
      if(draft.decks.length>=12) return say('Limite de 12 plataformas.');
      if(x<5 || x>columns-5 || y<100) return say('Afaste a plataforma da borda.');
      const next = {...draft,decks:[...draft.decks,{x,y}]};
      validateMap({...next,name:'Prévia'});
      draft=next;
    } else if(tool==='erase') {
      draft.decks=draft.decks.filter(d=>Math.abs(x-d.x)>halfDeck || Math.abs(y-d.y)>52);
    } else {
      const prev=last || {x,y}, steps=Math.max(1,Math.abs(prev.x-x));
      for(let i=1;i<=steps;i++) {
        const k=Math.round(prev.x+(x-prev.x)*i/steps);
        if(tool==='smooth') {
          const part=draft.floor.slice(Math.max(0,k-5),k+6);
          const mean=part.reduce((a,b)=>a+b,0)/part.length;
          for(let j=Math.max(0,k-2);j<=Math.min(columns,k+2);j++) draft.floor[j]=Math.round((draft.floor[j]+mean)/2);
        } else draft.floor[k]=Math.max(330,Math.min(970,Math.round(prev.y+(y-prev.y)*i/steps)));
      }
      last={x,y};
    }
    draw();
    attempt(()=>{validateMap({...draft,name:'Prévia'});say(draft.decks.length+' / 12 plataformas • Largura adaptada aos participantes');});
  }
  canvas.onpointerdown = e => {
    if(!e.isPrimary || e.button!==0) return;
    canvas.setPointerCapture(e.pointerId); last=null; remember(); attempt(()=>stroke(e));
  };
  canvas.onpointermove = e => {
    if(canvas.hasPointerCapture(e.pointerId) && last) stroke(e);
  };
  canvas.onlostpointercapture = () => {last=null;};
  $('#mapUndo').onclick = () => { if(history.length) load(history.pop()); say('Alteração desfeita.'); };
  for(const id of ['mapFlat','mapHills']) $('#'+id).onclick = () => {
    remember(); draft.decks=[]; draft.floor=id==='mapFlat'?Array(columns+1).fill(720):hills(); draw();say('Base aplicada.');
  };
  $('#mapSave').onclick = () => attempt(()=>{
    const map=validateMap(draft);
    const next=[map,...maps];
    localStorage.setItem(key,JSON.stringify(next));
    maps=next;refresh();library.value='0';say('Cópia salva neste navegador. Exporte para levar a outro servidor.');
  });
  $('#mapExport').onclick = () => attempt(()=>{
    const map=validateMap(draft), link=document.createElement('a');
    link.href=URL.createObjectURL(new Blob([JSON.stringify(map)],{type:'application/json'}));
    link.download=map.name+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),2000);
  });
  $('#mapCode').onclick = () => {
    const panel = $('#mapShare'), text = $('#mapText');
    panel.hidden = !panel.hidden;
    if (!panel.hidden) {
      text.value = JSON.stringify(draft);
      text.focus();text.select();
    }
  };
  $('#mapRead').onclick = () => {
    try {
      const map = validateMap(JSON.parse($('#mapText').value));
      remember();load(map);$('#mapShare').hidden=true;say('Código carregado.');
    } catch { say('Código inválido. Cole o mapa completo.'); }
  };
  $('#mapImport').onclick = () => $('#mapFile').click();
  $('#mapFile').onchange = async e => {
    const file=e.target.files[0]; e.target.value='';
    if(!file) return;
    if(file.size>16384) return say('Arquivo muito grande. Máximo: 16 KB.');
    try { const map=validateMap(JSON.parse(await file.text()));remember();load(map);say('Mapa importado. Salve uma cópia ou aplique à sala.'); }
    catch { say('Não foi possível abrir o mapa. Confira o arquivo JSON.'); }
  };
  $('#mapDisable').onclick = () => { clear();dialog.close();toast('Terreno automático restaurado.'); };
  $('#mapApply').onclick = () => attempt(()=>{
    selected=validateMap(draft);
    start.textContent='✎ MAPA ATIVO • '+selected.name;
    $('#createForm [name=mapType]').disabled=true;
    dialog.close();toast('Mapa aplicado. Agora crie a sala.');
  });
  return {selected:()=>selected,clear};
}
