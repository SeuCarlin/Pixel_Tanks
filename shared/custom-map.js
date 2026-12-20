import { WORLD } from './constants.js';
import { mapWidthForPlayers } from './map-layout.js';

export const themes = ['plains','crystal','storm','technology','spores','favela'];
export const columns = 128;
export const halfDeck = 4;
const integer = (n,min,max) => Number.isInteger(n) && n >= min && n <= max;
export function validateMap(value) {
  const fail = () => { throw Error('Mapa inválido. Confira o arquivo e o formato do terreno.'); };
  if (value?.version !== 1 || !themes.includes(value.theme) || typeof value.name !== 'string') fail();
  const name = value.name.trim().replace(/[<>\x00-\x1f]/g,'').slice(0,26);
  if (!name || !Array.isArray(value.floor) || value.floor.length !== columns+1 ||
      !Array.isArray(value.decks) || value.decks.length > 12) fail();
  const floor = Array.from(value.floor);
  if (!floor.every(y => integer(y,330,970))) fail();
  const decks = [];
  for (const point of value.decks) {
    if (!point || !integer(point.x,5,columns-5) || !integer(point.y,100,870)) fail();
    const {x,y} = point;
    if (Math.min(...floor.slice(x-halfDeck-1,x+halfDeck+2)) < y+100)
      throw Error('Deixe mais espaço entre o solo e a plataforma.');
    if (decks.some(d=>Math.abs(d.x-x)<=2*halfDeck && Math.abs(d.y-y)<100))
      throw Error('Plataformas muito próximas.');
    decks.push({x,y});
  }
  return {version:1,name,theme:value.theme,floor,decks};
}

export function customTerrain(map, count) {
  const arenaWidth = mapWidthForPlayers(count);
  const heights = Array.from({length:WORLD.width}, (_,x)=>{
    const u = Math.min(columns,x*columns/arenaWidth);
    const i = Math.floor(u), t = u-i;
    return Math.round(map.floor[i]*(1-t)+map.floor[Math.min(columns,i+1)]*t);
  });
  // Reserve one level landing pad per seat, including on very steep drawings.
  const spawnPads = Array.from({length:count},(_,i)=>Math.round((i+.5)*arenaWidth/count));
  for (const x of spawnPads) {
    const level = Math.max(...heights.slice(x-42,x+43));
    heights.fill(level,x-42,x+43);
  }
  const scale = n => Math.round(n*arenaWidth/columns);
  const floatingPlatforms = map.decks.map(({x,y},i)=>({
    id:'deck'+i, x:scale(x-halfDeck), baseX:scale(x-halfDeck), y,
    width:scale(2*halfDeck),height:10,moving:false,amplitude:0,phase:0,period:6000,
    durability:100,active:true
  }));
  return {spawnPads,type:map.theme,biome:map.theme,arenaWidth,heights,cavities:[],platforms:[],floatingPlatforms,initialWaterZones:[]};
}
