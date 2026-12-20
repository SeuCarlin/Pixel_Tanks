import { validateMap } from '../shared/custom-map.js';
import { pennants } from '../shared/daily.js';
import { campaignRules, missions } from '../shared/campaign.js';
import crypto from 'node:crypto';
import { CLASS_BALANCE, CLASS_DEFS, CLASS_STATS, DEFAULT_ARSENAL, PLAYER_COLORS, SELECTABLE_ARSENAL_ITEMS, TEAM_COLORS } from '../shared/constants.js';
import { createGame, sanitizeRules } from './game.js';
import { driveStats } from '../shared/movement.js';
import { chooseBotArsenal, chooseBotClass } from './bot-loadout.js';
import { resolveTerrainType } from './terrain.js';
import { mapWidthForPlayers } from '../shared/map-layout.js';

const cleanName = (value, fallback) => String(value || fallback).trim().replace(/[<>]/g, '').slice(0, 18);
const dealArsenal = () => [...SELECTABLE_ARSENAL_ITEMS];
function syncTeamAppearance(room) {
  const mode = room.rules.gameMode;
  const count = Math.max(2, Math.min(room.rules.teamCount || 2, room.players.length));
  room.players.forEach((player, index) => {
    player.team = ['teams', 'teamHill'].includes(mode) ? `team-${index % count + 1}` : player.isBot ? 'bots' : 'humans';
    player.color = ['teams', 'teamHill'].includes(mode) ? TEAM_COLORS[index % count] : mode === 'coop' ? TEAM_COLORS[player.isBot ? 1 : 0] : PLAYER_COLORS[index % PLAYER_COLORS.length];
  });
}

function rerollBotArsenal(bot) {
  const previous = bot.arsenal.join(',');
  let next = chooseBotArsenal(bot.classType);
  for (let attempt = 0; next.join(',') === previous && attempt < 4; attempt += 1) next = chooseBotArsenal(bot.classType);
  if (next.join(',') === previous) {
    next[0] = SELECTABLE_ARSENAL_ITEMS.find((type) => !next.includes(type));
  }
  bot.arsenal = next;
}

function syncBotClasses(room) {
  if (!['teams', 'teamHill', 'coop'].includes(room.rules.gameMode)) return;
  for (const team of new Set(room.players.map((player) => player.team))) {
    const members = room.players.filter((player) => player.team === team);
    const occupied = new Set(members.filter((player) => !player.isBot && player.classSelected).map((player) => player.classType));
    const reroll = [];
    for (const bot of members.filter((player) => player.isBot)) {
      if (occupied.has(bot.classType)) reroll.push(bot);
      else occupied.add(bot.classType);
    }
    for (const bot of reroll) {
      bot.classType = chooseBotClass([...occupied]);
      rerollBotArsenal(bot);
      const gameBot = room.game?.players.find((player) => player.id === bot.id);
      if (gameBot) {
        const previousMax = gameBot.maxHealth;
        gameBot.classType = bot.classType;
        gameBot.maxHealth = room.rules.health + (CLASS_STATS[bot.classType]?.health || 0);
        gameBot.health = Math.min(gameBot.maxHealth, gameBot.health + Math.max(0, gameBot.maxHealth - previousMax));
        gameBot.spiderClimb = false;
        gameBot.fuel = driveStats(gameBot).maxFuel;
        gameBot.arsenal = [...bot.arsenal];
        if (bot.classType === 'saboteur' && !gameBot.arsenal.includes('teslaOrb')) gameBot.arsenal.push('teslaOrb');
        gameBot.ammo = Object.fromEntries(gameBot.arsenal.map((type) => [type, ['superheat', 'mixer'].includes(type) ? 0 : 1])); gameBot.superheatEnemyTurns = 0;
        gameBot.megaCannonCharge = 0;
      }
      occupied.add(bot.classType);
    }
  }
}

export class RoomManager {
  constructor(options = {}) { this.rooms = new Map(); this.collectionFor = options.collectionFor; this.onBroadcastEnd = options.onBroadcastEnd; }
  create(socket, payload = {}) {
    const stage = payload.campaign;
    if (stage != null) {
      const completed = this.collectionFor?.(payload.accountId)?.campaign || 0;
      payload = { pennant:payload.pennant,nickname:payload.nickname, accountId:payload.accountId,
        rules:campaignRules(stage, completed), roomName:missions[stage-1].name };
    }
    let code; do { code = crypto.randomBytes(3).toString('hex').toUpperCase(); } while (this.rooms.has(code));
    const player = this.makePlayer(socket, payload.nickname, 0, payload.accountId);
    player.pennant = typeof payload.pennant === 'string' && Object.hasOwn(pennants,payload.pennant) ? payload.pennant : 'none';
    const rules = sanitizeRules(payload.debugMode ? { maxPlayers: 2, botCount: 1, botDifficulty: 'easy', roundLimit: 50, turnSeconds: 90, powerupCount: 0, gameSpeed: 1, mapType: 'flat', health: 300, gameMode: 'ffa', classesEnabled: true, mines: false, enabledEvents: [] } : payload.quickTraining ? { maxPlayers: 2, botCount: 1, botDifficulty: 'easy', roundLimit: 10, turnSeconds: 30, powerupCount: 16, gameSpeed: 1, mapType: 'flat', health: 200, gameMode: 'ffa', classesEnabled: true, mines: false } : payload.rules);
    if (payload.customMap != null && !payload.quickTraining && !payload.debugMode) {
      rules.customMap = validateMap(payload.customMap);
      rules.mapType = rules.customMap.theme;
    }
    if (stage != null) rules.campaign = stage;
    rules.training = Boolean(payload.quickTraining);
    rules.debugMode = Boolean(payload.debugMode);
    if (rules.variant === 'boss') rules.botCount = 1;
    rules.botCount = Math.min(rules.botCount, rules.maxPlayers - 1);
    const bots = Array.from({ length: rules.botCount }, (_, index) => this.makeBot(index, index + 1));
    if (rules.variant === 'boss') Object.assign(bots[0], { nickname:'TITÃ',classType:'armored',personality:'strategist',arsenal:['heavy','cluster','zeus'] });
    if (rules.training) { player.classType = 'armored'; player.classSelected = true; player.arsenal = ['heavy', 'zeus', 'jump']; player.arsenalSelected = true; player.ready = true; }
    if (rules.debugMode) { player.classType = 'armored'; player.classSelected = true; player.arsenal = [...SELECTABLE_ARSENAL_ITEMS]; player.arsenalSelected = true; player.ready = true; bots[0].classType = 'armored'; bots[0].personality = 'defensive'; rules.debugBotPassive = true; }
    if (rules.training || rules.debugMode) { player.classOffer = Object.keys(CLASS_DEFS); player.arsenalOffer = dealArsenal(); }
    const mapSeed = rules.seed || crypto.randomInt(100000, 999999);
    const room = { code, listed: payload.listed === true && !rules.debugMode && !rules.training, name: cleanName(payload.roomName, 'Batalha rápida'), hostId: player.id, rules, players: [player, ...bots], spectators: [], game: null, mapSeed, mapTypeResolved: resolveTerrainType(mapSeed, rules.mapType), scenarioRerolls: 0, createdAt: Date.now() };
    syncTeamAppearance(room); syncBotClasses(room);
    if (rules.training) { room.game = createGame(room, true); room.game.rouletteEndsAt = Date.now() + 4200; }
    if (rules.debugMode) { room.game = createGame(room, true); room.game.rouletteWinnerIndex = 0; room.game.rouletteEndsAt = Date.now() + 850; }
    this.rooms.set(code, room); socket.roomCode = code; socket.playerId = player.id;
    return { room, token: player.token };
  }
  join(socket, payload = {}) {
    const code = String(payload.code || '').trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) throw new Error('Sala não encontrada.');
    const reconnect = payload.token && room.players.find((p) => p.token === payload.token);
    if (payload.token && !reconnect) throw new Error('A vaga expirou. Entre novamente.');
    if (reconnect) {
      if (reconnect.accountId && reconnect.accountId !== payload.accountId) throw new Error('Entre na conta vinculada a esta vaga.');
      const previous = reconnect.socket;
      reconnect.connected = true;
      reconnect.socket = socket;
      delete reconnect.disconnectedAt;
      socket.roomCode = code;
      socket.playerId = reconnect.id;
      if (previous && previous !== socket) {
        previous.roomCode = previous.playerId = null;
        previous.close?.(4001, 'Sessão retomada');
      }
      const tank = room.game?.players.find(p => p.id === reconnect.id);
      if (tank) tank.connected = true;
      return { room, token: reconnect.token };
    }
    if (payload.accountId && room.players.some((player) => player.accountId === payload.accountId)) throw new Error('Esta conta já está nesta sala.');
    if (room.game || room.players.length >= room.rules.maxPlayers) throw new Error(room.game ? 'A partida já começou.' : 'Sala lotada.');
    if (room.players.some((p) => p.nickname.toLowerCase() === String(payload.nickname).trim().toLowerCase())) throw new Error('Esse nickname já está em uso.');
    const player = this.makePlayer(socket, payload.nickname, room.players.length, payload.accountId);
    player.pennant = typeof payload.pennant === 'string' && Object.hasOwn(pennants,payload.pennant) ? payload.pennant : 'none';
    room.players.push(player); syncTeamAppearance(room); syncBotClasses(room); socket.roomCode = code; socket.playerId = player.id;
    return { room, token: player.token };
  }
  watch(socket, payload = {}) {
    const code = String(payload.code || '').trim().toUpperCase(); const room = this.rooms.get(code); if (!room) throw new Error('Sala não encontrada.'); room.spectators ||= [];
    const reconnect = payload.token && room.spectators.find((entry) => entry.token === payload.token);
    if (reconnect) {
      const previous = reconnect.socket;
      if (previous && previous !== socket) {
        previous.roomCode = null;
        previous.close?.(4001, 'Sessão retomada');
      }
      delete reconnect.disconnectedAt; reconnect.socket = socket; reconnect.connected = true;
      socket.roomCode = code; socket.spectatorId = reconnect.id; socket.isSpectator = true;
      return { room, spectator: reconnect };
    }
    const spectator = { id: `spectator-${crypto.randomUUID()}`, token: crypto.randomBytes(18).toString('hex'), nickname: cleanName(payload.nickname, `Espectador ${room.spectators.length + 1}`), connected: true, socket };
    room.spectators.push(spectator); socket.roomCode = code; socket.spectatorId = spectator.id; socket.isSpectator = true; return { room, spectator };
  }
  makePlayer(socket, nickname, index, accountId = null) {
    const collection = this.collectionFor?.(accountId);
    return { id: crypto.randomUUID(), token: crypto.randomBytes(18).toString('hex'), accountId, nickname: cleanName(nickname, `Player ${index + 1}`), color: PLAYER_COLORS[index], connected: true, socket, arsenal: [...DEFAULT_ARSENAL], arsenalOffer: collection ? [...collection.arsenal] : dealArsenal(), classOffer: collection ? [...collection.classes] : Object.keys(CLASS_DEFS), classType: 'armored', classSelected: false, arsenalSelected: false, ready: false };
  }
  makeBot(index, colorIndex) {
    const names = ['Rook', 'Vektor', 'Nova', 'Diesel', 'Pixel', 'Echo', 'Atlas', 'Bolt', 'Mako'];
    const personalities = ['aggressive', 'collector', 'defensive', 'demolisher', 'support', 'vengeful', 'strategist'];
    const classType = chooseBotClass();
    return { id: `bot-${crypto.randomUUID()}`, nickname: `BOT ${names[index]}`, color: PLAYER_COLORS[colorIndex], connected: true, isBot: true, personality: personalities[index % personalities.length], socket: null, arsenal: chooseBotArsenal(classType), classType, classSelected: true, arsenalSelected: true, ready: true };
  }
  redeemPreparationCode(code, playerId, secret) {
    const room = this.rooms.get(code);
    const player = room?.players.find(entry => entry.id === playerId && !entry.isBot);
    if (!player || room.game || player.classSelected || player.arsenalSelected || player.ready) throw new Error('Use o código antes de escolher classe e arsenal.');
    if (String(secret).replace(/\s/g, '').toUpperCase() !== 'ALLFREE') throw new Error('Código inválido.');
    player.preparationUnlocked = true;
    player.classOffer = Object.keys(CLASS_DEFS);
    player.arsenalOffer = dealArsenal();
    return room;
  }
  setClass(code, playerId, classType) {
    const room = this.rooms.get(code); if (!room || !room.rules.classesEnabled) throw new Error('As classes estão desativadas nesta partida.');
    if (room.game && room.game.phase !== 'class') throw new Error('O tempo para escolher a classe terminou.');
    const player = room.players.find((entry) => entry.id === playerId); if (!player || player.isBot) throw new Error('Jogador inválido.');
    if (!CLASS_DEFS[classType]) throw new Error('Escolha uma classe válida.');
    if (player.classOffer && !player.classOffer.includes(classType)) throw new Error('Libere esta classe na árvore de conquistas.');
    player.classType = classType;
    player.classSelected = true; player.ready = false;
    syncBotClasses(room);
    const gamePlayer = room.game?.players.find((entry) => entry.id === playerId);
    if (gamePlayer) {
      const previousMax = gamePlayer.maxHealth;
      gamePlayer.classType = classType;
      gamePlayer.maxHealth = room.rules.health + (CLASS_STATS[classType]?.health || 0);
      gamePlayer.health = Math.min(gamePlayer.maxHealth, gamePlayer.health + Math.max(0, gamePlayer.maxHealth - previousMax));
      gamePlayer.spiderClimb = false;
      gamePlayer.fuel = driveStats(gamePlayer).maxFuel;
      gamePlayer.arsenal = player.arsenal.filter((type) => SELECTABLE_ARSENAL_ITEMS.includes(type));
      if (classType === 'saboteur' && !gamePlayer.arsenal.includes('teslaOrb')) gamePlayer.arsenal.push('teslaOrb');
      if (classType === 'amphibian') gamePlayer.arsenal.push('waterCannon');
      gamePlayer.elementalCurrent = null; gamePlayer.elementalImprintTurn = 0;
      gamePlayer.ammo = Object.fromEntries(gamePlayer.arsenal.map((type) => [type, ['superheat', 'mixer'].includes(type) ? 0 : 1])); gamePlayer.superheatEnemyTurns = 0;
      room.game.weatherClouds = (room.game.weatherClouds || []).filter((cloud) => cloud.ownerId !== gamePlayer.id);
      if (classType === 'meteorologist') room.game.weatherClouds.push({ id: `weather-cloud-${gamePlayer.id}`, ownerId: gamePlayer.id, x: gamePlayer.x, y: Math.max(85, gamePlayer.y - 185), radius: CLASS_BALANCE.meteorologistCloudRadius, activatedTurn: room.game.turnNumber, turn: 0, lastStrike: null });
      gamePlayer.megaCannonCharge = 0;
    }
    return room;
  }
  setArsenal(code, playerId, choices) {
    const room = this.rooms.get(code); if (!room || (room.game && room.game.phase !== 'arsenal')) throw new Error('O tempo para alterar o arsenal terminou.');
    const player = room.players.find((entry) => entry.id === playerId); if (!player || player.isBot) throw new Error('Jogador inválido.');
    const clean = [...new Set(Array.isArray(choices) ? choices : [])].filter((type) => SELECTABLE_ARSENAL_ITEMS.includes(type));
    if (clean.length !== 3) throw new Error('Escolha exatamente 3 itens para o arsenal.');
    if (clean.some((type) => !player.arsenalOffer?.includes(type))) throw new Error('Escolha somente entre as cartas oferecidas.');
    player.arsenal = clean;
    player.arsenalSelected = true; player.ready = false;
    const gamePlayer = room.game?.players.find((entry) => entry.id === playerId);
    if (gamePlayer) { gamePlayer.arsenal = [...clean]; if (player.classType === 'saboteur' && !gamePlayer.arsenal.includes('teslaOrb')) gamePlayer.arsenal.push('teslaOrb'); if (player.classType === 'amphibian') gamePlayer.arsenal.push('waterCannon'); gamePlayer.ammo = Object.fromEntries(gamePlayer.arsenal.map((type) => [type, ['superheat', 'mixer'].includes(type) ? 0 : 1])); gamePlayer.superheatEnemyTurns = 0; gamePlayer.mixerLastUsedRound = null; }
    return room;
  }
  start(code, playerId) {
    const room = this.rooms.get(code);
    if (!room || room.hostId !== playerId) throw new Error('Apenas o anfitrião pode iniciar.');
    if (room.players.length < 2) throw new Error('São necessários pelo menos 2 jogadores.');
    if (room.rules.gameMode === 'coop' && !room.players.some((player) => player.isBot)) throw new Error('O modo cooperativo precisa de pelo menos um bot adversário.');
    room.game = createGame(room); return room;
  }
  rerollScenario(code, playerId) {
    const room = this.rooms.get(code);
    if (!room || room.hostId !== playerId) throw new Error('Apenas o anfitrião pode sortear outro cenário.');
    if (room.rules.customMap) throw new Error('Este mapa foi desenhado pelo anfitrião.');
    if (room.rules.campaign) throw new Error('O cenário da campanha é fixo.');
    if (room.game) throw new Error('O cenário só pode ser sorteado antes da partida.');
    let nextSeed = crypto.randomInt(100000, 999999);
    while (nextSeed === room.mapSeed || room.rules.mapType === 'random' && resolveTerrainType(nextSeed, room.rules.mapType) === room.mapTypeResolved) nextSeed = crypto.randomInt(100000, 999999);
    room.mapSeed = nextSeed;
    room.mapTypeResolved = resolveTerrainType(nextSeed, room.rules.mapType);
    room.scenarioRerolls = (room.scenarioRerolls || 0) + 1;
    return room;
  }
  setReady(code, playerId) {
    const room = this.rooms.get(code);
    if (!room || room.game) throw new Error('A partida já começou.');
    const player = room.players.find((entry) => entry.id === playerId && !entry.isBot && entry.connected);
    if (!player) throw new Error('Jogador inválido.');
    if (room.players.length < 2) throw new Error('São necessários pelo menos 2 jogadores.');
    if (room.rules.gameMode === 'coop' && !room.players.some((entry) => entry.isBot)) throw new Error('O modo cooperativo precisa de pelo menos um bot adversário.');
    if (!player.ready && room.rules.classesEnabled && !player.classSelected) throw new Error('Escolha sua classe antes de marcar Pronto.');
    if (!player.ready && !player.arsenalSelected) throw new Error('Escolha seu arsenal antes de marcar Pronto.');
    player.ready = !player.ready;
    if (room.players.every((entry) => entry.ready)) room.game = createGame(room, true);
    return room;
  }
  publicRoom(room) {
    if (this.collectionFor && !room.game) for (const player of room.players.filter(entry => !entry.isBot && !entry.preparationUnlocked)) {
      const collection = this.collectionFor(player.accountId);
      player.classOffer = [...collection.classes]; player.arsenalOffer = [...collection.arsenal];
    }
    const mapTypeResolved = room.game?.terrain?.type || room.mapTypeResolved || room.rules.mapType;
    return { code: room.code, name: room.name, hostId: room.hostId, rules: { ...room.rules, mapType: mapTypeResolved, seed: room.mapSeed }, mapTypeResolved, mapSeed: room.mapSeed, scenarioRerolls: room.scenarioRerolls || 0, arenaWidth: room.game?.terrain?.arenaWidth || mapWidthForPlayers(room.players.length), players: room.players.map(({ socket, token, accountId, ...p }) => p), spectators: (room.spectators || []).map(({ socket, token, ...entry }) => entry), spectatorCount: (room.spectators || []).filter((entry) => entry.connected).length, phase: room.game?.phase || 'lobby' };
  }
  liveRooms() {
    return [...this.rooms.values()].filter(room =>
      room.listed && room.game?.phase === 'playing' && room.players.some(p=>!p.isBot && p.connected)
    ).slice(0,50).map(room => ({
      code:room.code, name:room.name, map:room.mapTypeResolved,
      mode:room.rules.variant || room.rules.gameMode,
      round:room.game.roundNumber, limit:room.game.roundLimit,
      alive:room.game.players.filter(p=>p.alive).length, count:room.game.players.length,
      viewers:room.spectators.filter(s=>s.connected).length, paused:Boolean(room.game.paused)
    }));
  }
  closeRoom(room) {
    this.rooms.delete(room.code);
    for (const {socket} of room.spectators || []) {
      if (!socket) continue;
      socket.roomCode = socket.spectatorId = null;
      socket.isSpectator = false;
      this.onBroadcastEnd?.(socket);
    }
  }
  openRooms() {
    return [...this.rooms.values()].filter(r => r.listed && !r.game && r.players.length < r.rules.maxPlayers && r.players.some(p => !p.isBot && p.connected))
      .slice(0, 50).map(r => ({ code: r.code, name: r.name, count: r.players.length, capacity: r.rules.maxPlayers, map: r.mapTypeResolved }));
  }
  expireSeats(room, now = Date.now()) {
    const viewers = room.spectators?.length || 0;
    if (viewers) room.spectators = room.spectators.filter(s => s.connected || now-s.disconnectedAt<60000);
    let changed = viewers !== (room.spectators?.length || 0);
    for (const player of [...room.players]) {
      if (player.disconnectedAt == null || now - player.disconnectedAt < 60000) continue;
      this.disconnect({ roomCode: room.code, playerId: player.id }, true);
      changed = true;
    }
    return changed;
  }
  disconnect(socket, permanent = false) {
    const room = this.rooms.get(socket.roomCode); if (!room) return null;
    if (socket.isSpectator) { const spectator = (room.spectators || []).find((entry) => entry.id === socket.spectatorId); if (spectator?.socket === socket) { spectator.connected = false; spectator.socket = null; spectator.disconnectedAt = Date.now(); } return room; }
    const player = room.players.find((p) => p.id === socket.playerId);
    if (!player || (player.socket && player.socket !== socket)) return null;
    player.connected = false; player.socket = null;
    if (!permanent) {
      player.disconnectedAt = Date.now();
      if (!room.game) player.ready = false;
      const tank = room.game?.players.find(p => p.id === player.id);
      if (tank) tank.connected = false;
      return room;
    }
    delete player.disconnectedAt;
    player.token = null;
    if (room.game && player && !player.isBot) {
      player.isBot = true; player.nickname = `${player.nickname} [BOT]`;
      const gamePlayer = room.game.players.find((p) => p.id === player.id);
      if (gamePlayer) { gamePlayer.isBot = true; gamePlayer.connected = true; }
      const humans = room.players.filter((p) => !p.isBot && p.connected);
      if (room.hostId === player.id) room.hostId = (humans[0] || room.players.find(p => !p.isBot))?.id;
      if (room.players.every(p => p.isBot)) this.closeRoom(room);
    }
    if (!room.game) {
      room.players = room.players.filter((p) => p.id !== socket.playerId);
      if (room.players.length) { syncTeamAppearance(room); syncBotClasses(room); }
      const humans = room.players.filter((p) => !p.isBot);
      if (!humans.length) this.closeRoom(room);
      else if (room.hostId === socket.playerId) room.hostId = humans[0].id;
    }
    return room;
  }

  leave(socket) {
    const room = this.disconnect(socket, true);
    if (room && socket.isSpectator) room.spectators = room.spectators.filter(s => s.id !== socket.spectatorId);
    socket.isSpectator = false;
    socket.spectatorId = null;
    return room;
  }
}
