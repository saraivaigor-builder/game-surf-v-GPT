// O jogo: máquina de estados que liga simulação, render, áudio, controles e interface.
//
// Regra de ouro (docs/ARQUITETURA.md §8): `pause()` só é chamada pelo evento 'pause' do módulo de
// input, que só nasce de toque intencional no botão, de Esc/P ou do Start. Sair do app congela em
// silêncio; voltar retoma com uma contagem curta. Nada mais interrompe uma onda.
import { clamp } from '../core/math.js';
import { hashSeed } from '../core/rng.js';
import { Loop } from './loop.js';
import { Profile } from './profile.js';
import { IntentLog, IntentPlayer, quantizeIntent } from './replay.js';
import { WaveTracker, endText, qualityLabel, wipeoutText } from './tracker.js';
import { SIM_VERSION, buildRide, newWaveMeta } from './setup.js';
import {
  Heat, RIVALS, newChampionship, champHeat, advanceChampionship, champView, CIRCUIT,
  dailyChallenge, dailyView, submitDaily, dayKey, dayText,
} from './modes.js';
import { THUMBS } from '../data/thumbs.js';
import { LESSONS, lessonFor, lessonViews, firstWave } from './lessons.js';
import { BEACHES, BEACH_BY_ID, REGIONS, SIZES, WINDS, TIDES, HOURS, conditionsOfTheDay } from '../data/beaches.js';
import { BOARDS } from '../data/boards.js';
import { SURFERS } from '../data/surfers.js';
import { DIFFICULTIES, SCHEMES, GRIPS } from '../data/levels.js';
import { DT } from '../sim/ride.js';

const TAIL = 1.15;            // s de simulação depois do fim da onda (ver a queda, a saída)
const COUNT_STEP = 0.45;      // s por número da contagem de retomada
const KMH = 3.6;
const SIDES = [{ id: 'auto', name: 'Tanto faz' }, { id: 'esquerda', name: 'Esquerda' }, { id: 'direita', name: 'Direita' }];
const HEAT_BOOST = { iniciante: -1.6, intermediario: -0.7, avancado: 0, profissional: 0.5 };

/** Tempo de tela de cada dica do treinador da primeira onda (s de onda). */
const COACH_HINT_S = 6;
/** Plano de abertura (s): a primeira onda da sessão em cada praia, e o corte curto de "mais uma onda". */
const INTRO_FIRST = 2.4, INTRO_AGAIN = 1.0;
/** Pausa parada há este tempo (s): o áudio dorme até o próximo toque. */
const PAUSE_AUDIO_S = 4;
/** Replay de fundo: no máximo estes passos de simulação por quadro até chegar ao melhor momento. */
const SKIP_PER_FRAME = 300;
/** Uma onda só conta como surfada (para XP de bateria e de etapa) com pelo menos uma manobra. */
const surfed = (w) => w.points > 0 && w.tricks.length > 0;
const SAVE_FAIL_TEXT = 'O progresso não está sendo salvo: este navegador não deixa gravar. O jogo segue só nesta sessão.';
const SAVE_LOST_TEXT = 'O progresso salvo estava ilegível e não pôde ser lido. Um perfil novo foi criado.';
const RESTART_NOTE = 'Em bateria, reiniciar gasta a onda: ela conta como nota zero.';
const QUIT_NOTE = 'Sair agora gasta a onda: ela conta como nota zero.';

export class Game {
  /**
   * @param {object} deps módulos já construídos (main.js monta; os testes podem trocar)
   * @param {import('../render/view.js').GameView} deps.view
   * @param {object} deps.audio @param {import('../input/index.js').InputManager} deps.input
   * @param {object} deps.ui @param {Profile} deps.profile
   * @param {(ride:object, kind:string, seed:number) => {intent:(state:object, ride:object) => object}} [deps.makeBot]
   */
  constructor(deps) {
    this.view = deps.view; this.audio = deps.audio; this.input = deps.input; this.ui = deps.ui;
    this.profile = deps.profile; this.makeBot = deps.makeBot || null;
    /** Demonstração e testes: função (state, ride) → Intent que joga no lugar do toque. Nula no jogo normal. */
    this.autopilot = null;
    /** Surfista 3D definitivo ({ setLook, reset, onEvent }); entra quando os modelos carregam. */
    this.surferRig = null;
    this.state = 'boot';
    this.run = null;               // onda em andamento (ao vivo, replay ou vitrine do menu)
    this.ctx = null;               // contexto do modo: { mode, rules, beachId, cond, heat, daily, lesson, session }
    this.count = null;             // contagem de retomada
    this.lastReplay = null;
    this.returnTo = 'inicio';
    this._sessionSeed = (Date.now() ^ (Math.random() * 0x7fffffff)) >>> 0;   // fora da simulação: só escolhe a próxima onda
    this._waveCount = 0;
    this._hud = {
      phase: 'drop', points: 0, pending: 0, mult: 1, chain: 0, comboTime: 0, speed: 0, speedNorm: 0, tube: false, tubeTime: 0, balance: 1, air: false, airTime: 0, spin: 0, progress: 0, nota: null, wavesLeft: null, need: null,
      // bateria, em texto pronto (a interface não deduz nada de `need`): rótulo e valor da nota necessária
      heatLabel: '', heatValue: '',
      // física da rodada 3: janela da espuma (s que restam para voltar à face) e quanto a onda já esperou (s)
      rescue: 0, waveLag: 0,
      // plano de abertura: segundos que restam (0 = acabou). O HUD fica reduzido enquanto a câmera mostra a praia.
      intro: 0,
    };
    this._neutral = { steerX: 0, steerY: 0, action: false };
    this._it = { steerX: 0, steerY: 0, action: false };
    this._live = { steerX: 0, steerY: 0, action: false };
    this._pauseDraw = 0; this._pauseIdle = 0; this._pauseAudioOff = false;
    this._saveWarned = false;
    this.loop = new Loop({ dt: DT, step: () => this._step(), frame: (dt, alpha, raw) => this._frame(dt, raw) });
    this.profile.onSaveFail = () => this._warnSave();

    this.input.on('pause', () => this._onPauseCommand());
    this.input.on('freeze', () => this._freeze());
    this.input.on('thaw', () => this._thaw());
    this.input.on('layout', () => { this.view.resize(); this.ui.resize(); this._pauseDraw = 2; });
    this.input.on('gesture', () => this.audio.unlock());
    this.input.setEnabled(false);
    this._applySettings();
  }

  start() {
    this.view.setBeach(this.profile.beach, this.profile.conditionsFor(this.profile.beachId));
    this._startShowcase();
    this.loop.simulating = true;
    this.loop.start();
    this.state = 'abertura';
    this.ui.show('abertura', { version: '2.0' });
  }

  // ═════════════════════════════ laço ═════════════════════════════

  _step() {
    const run = this.run;
    if (!run || this.count || this.state === 'pausa') return;
    const ride = run.ride;
    if (run.kind === 'live') {
      // O comando entra na simulação já no formato em que é gravado (1/127, sem zero negativo):
      // a partida e o replay recebem exatamente os mesmos números.
      const src = this.autopilot ? this.autopilot(ride.state, ride) : this.input.intent();
      const it = this._live;
      it.steerX = src.steerX; it.steerY = src.steerY; it.action = src.action;
      quantizeIntent(it);
      const cmd = this._commanding(it, ride.state);
      if (cmd) run.cmdSteps++;
      run.log.push(it);
      ride.step(it);
      run.tracker.sample(ride.state);
      // Durante o plano de abertura os controles já valem, mas a lição ainda não começou a contar:
      // a primeira dica só aparece (e só então pode ser cumprida) quando a câmera chega.
      if (run.intro > 0) { run.intro -= DT; this._drain(run, true, false); }
      else { this._drain(run, true, true); if (run.guide) run.guide.sample(ride.state, DT, cmd, it.action); }
      if (ride.done) { run.tail += DT; if (run.tail >= TAIL) this._finishWave(); }
    } else if (run.kind === 'replay') {
      if (run.skip > 0) return;                  // ainda avançando até o melhor momento (ver _frame)
      if (run.player.done) { this._replayEnded(run); return; }
      ride.step(run.player.next(this._it));
      this._drain(run, false);
    } else {                                   // vitrine do menu: um bot surfando atrás das telas
      ride.step(run.bot ? run.bot.intent(ride.state, ride) : this._neutral);
      this._drain(run, false);
      if (ride.done) { run.tail += DT; if (run.tail >= 2.2) this._startShowcase(); }
    }
  }

  _drain(run, live, guide = true) {
    const evs = run.ride.drainEvents();
    for (let i = 0; i < evs.length; i++) {
      const ev = evs[i];
      this.view.onEvent(ev);
      if (this.surferRig) this.surferRig.onEvent(ev);
      if (run.kind !== 'showcase') this.audio.onEvent(ev);
      if (!live) continue;
      run.tracker.onEvent(ev);
      if (guide && run.guide) run.guide.onEvent(ev);
      this._hudEvent(ev);
    }
  }

  /**
   * O jogador está comandando neste passo? (Lição e treinador só contam o que acontece com comando.)
   * Robôs de teste e o módulo de input nos esquemas de arrasto: qualquer comando diferente de neutro.
   * No "Um toque" a prancha desce e volta ao meio da face sozinha quando ninguém toca; ali só conta
   * o que é do dedo: segurar (sobe forte), toque duplo (volta para a espuma), o segundo dedo, e
   * qualquer gesto no ar. Se o módulo de input expuser `active` (há dedo, tecla ou controle), vale ele.
   */
  _commanding(it, st) {
    if (!this.autopilot) {
      if (typeof this.input.active === 'boolean') return this.input.active;
      if (this.profile.settings.scheme === 'umtoque' && st.phase !== 'air') return it.action || it.steerY > 0.45 || it.steerY < -0.9 || it.steerX < -0.1;
    }
    return it.action || it.steerX !== 0 || it.steerY !== 0;
  }

  /**
   * @param {number} dt tempo do quadro, já com o corte de buracos (o que anda o jogo)
   * @param {number} [raw] tempo real do quadro, sem corte e sem câmera lenta: só o governador de qualidade usa
   */
  _frame(dt, raw = dt) {
    const run = this.run;
    if (this.count) this._tickCount(dt);
    const paused = this.state === 'pausa';
    if (run) {
      if (this.state === 'surf') {
        this.ui.hud.update(this._hudFrame(run));
        if (run.guide) this._lessonTick(run);
      } else if (this.state === 'replay') {
        this.ui.replay.update({ t: run.ride.state.t, duration: run.player.length * DT, playing: this.loop.simulating, speed: this.loop.timeScale });
      }
      if (run.skip > 0) this._replaySkip(run);
      if (!this._pauseAudioOff) this.audio.frame(run.kind === 'showcase' ? null : run.ride.state, paused ? 0 : dt);
    }
    if (paused) {
      // Pausa de verdade: desenha o quadro parado (e de novo se a tela mudar de tamanho ou um ajuste
      // mexer na imagem) e para de desenhar; parada há alguns segundos, o áudio dorme até o próximo toque.
      if (this._pauseDraw > 0) { this._pauseDraw--; this.view.update(0, 0); }
      this._pauseIdle += raw;
      if (!this._pauseAudioOff && this._pauseIdle >= PAUSE_AUDIO_S) { this._pauseAudioOff = true; this.audio.suspend('pausa'); }
      return;
    }
    // O governador recebe o tempo real do quadro: câmera lenta (resultado, replay) não é aparelho rápido.
    this.view.update(dt * this.loop.timeScale, raw);
  }

  /** Mexeram no jogo durante a pausa (ou ela acabou): o áudio volta. */
  _pauseWake() {
    this._pauseIdle = 0;
    if (this._pauseAudioOff) { this._pauseAudioOff = false; this.audio.resume('pausa'); }
  }

  /** Aviso único de que o navegador não está gravando o progresso (armazenamento cheio ou indisponível). */
  _warnSave() {
    if (this._saveWarned) return;
    this._saveWarned = true;
    this.ui.toast(SAVE_FAIL_TEXT, 'erro');
  }

  /** O que as telas precisam saber do armazenamento: `{ ok, text }` (text nulo quando está tudo gravando). */
  _storageData() {
    const down = this.profile.saved === false || this.profile.storageDown;
    return { ok: !down, text: down ? SAVE_FAIL_TEXT : null };
  }

  // ═════════════════════════════ ciclo de vida ═════════════════════════════

  /** Único caminho para a pausa. */
  _onPauseCommand() {
    if (this.state === 'surf' && !this.count) this.pause();
    // Esc/P com os Ajustes abertos por cima da pausa: volta para o menu de pausa. A onda não pode
    // voltar a andar escondida atrás da tela de ajustes.
    else if (this.state === 'pausa' && this._settingsOverPause()) this._back();
    else if (this.state === 'pausa') this.resume();
    else if (this.state === 'replay') this._action('replay-sair');
  }

  _settingsOverPause() { return this._settingsFrom === 'pausa' && this.ui.current === 'ajustes'; }

  /**
   * Dados do menu de pausa. Em bateria, reiniciar e sair gastam a onda (nota zero): o app manda o
   * aviso pronto em `restartNote` / `quitNote` e a interface desenha.
   */
  _pauseData() {
    const ctx = this.ctx, heat = !!(ctx && ctx.heat);
    return {
      mode: ctx.mode, beach: BEACH_BY_ID[ctx.beachId], canRestart: true,
      costsWave: heat,
      restartLabel: heat ? 'Reiniciar (gasta a onda)' : 'Reiniciar a onda',
      restartNote: heat ? RESTART_NOTE : null,
      quitNote: heat && ctx.mode === 'campeonato' ? QUIT_NOTE : null,
      wavesLeft: heat ? ctx.heat.wavesLeft : null,
    };
  }

  /** Na pausa o jogo não desenha sozinho: quem mexer na imagem com ele parado (contexto gráfico devolvido, surfista 3D que acabou de carregar) pede um quadro. */
  redraw() { this._pauseDraw = 2; }

  pause() {
    if (this.state !== 'surf') return;
    this.state = 'pausa';
    this._pauseDraw = 2; this._pauseIdle = 0;
    this.input.setEnabled(false);
    this.audio.setScene('pausa'); this.audio.ui('toque');
    this.ui.overlay('pausa', this._pauseData());
  }

  resume() {
    if (this.state !== 'pausa') return;
    if (this._settingsOverPause()) { this._settingsFrom = null; this.ui.hide(); }
    this.state = 'surf';
    this._pauseWake();
    this.audio.setScene('onda');
    this.input.setEnabled(true);
    this._startCount();
  }

  /** App foi para segundo plano: congela tudo em silêncio. Nenhum menu. */
  _freeze() {
    this.loop.freeze();
    this.audio.suspend('app');
  }

  /** Voltou: retoma sozinho. Se havia uma onda em andamento, dá uma contagem curta antes. */
  _thaw() {
    this.loop.thaw();
    this.audio.resume('app');
    this._pauseDraw = 2;
    if (this.state === 'surf') this._startCount();
  }

  _startCount() {
    this.count = { n: 3, t: 0 };
    this.ui.overlay('contagem', { n: 3 });
  }

  _tickCount(dt) {
    const c = this.count;
    c.t += dt;
    if (c.t < COUNT_STEP) return;
    c.t = 0; c.n--;
    if (c.n > 0) { this.ui.overlay('contagem', { n: c.n }); return; }
    this.count = null;
    this.ui.overlay(null);
    if (this.run && this.run.guide) this.run.hint = -1;      // a dica da lição volta depois da contagem
    this.input.reset();
  }

  // ═════════════════════════════ ações da interface ═════════════════════════════

  /** Entrada única das ações da UI (ver docs/UI-CONTRATO.md). */
  action(type, p = {}) { this._action(type, p); }

  _action(type, p = {}) {
    this.audio.unlock();
    if (this.state === 'pausa') { this._pauseWake(); this._pauseDraw = 2; }
    switch (type) {
      case 'abrir': this.audio.ui('abrir'); this.goHome(); break;
      case 'surfar': this._surfar(); break;
      case 'ir': this._go(p.to); break;
      case 'voltar': this.audio.ui('voltar'); this._back(); break;
      case 'praia': this._selectBeach(p.id); break;
      case 'condicao': this.profile.setCondition(this.profile.beachId, p.key, p.value); this._refreshBeach(); break;
      case 'dificuldade': this.profile.setSetting('difficulty', p.id); this.ui.patch(this._beachesData()); break;
      case 'surfista': this.profile.surferId = p.id; this.profile.save(); this.ui.patch(this._quiverData()); break;
      case 'prancha': if (this.profile.boardUnlocked(p.id)) { this.profile.boardId = p.id; this.profile.save(); } this.ui.patch(this._quiverData()); break;
      case 'ajuste': this.profile.setSetting(p.key, p.value); this._applySettings(); this.ui.patch(this._settingsData()); break;
      case 'apagar-progresso': this._resetProgress(); break;
      case 'licao': this._startLesson(p.id); break;
      case 'disputar': this._startChampHeat(); break;
      case 'proxima-onda': this._heatNext(); break;
      case 'outra-onda': this._again(); break;
      case 'trocar-praia': this._leaveWave(); this._go('praias'); break;
      case 'replay': this._openReplay(p.id); break;
      case 'continuar': this.resume(); break;
      case 'reiniciar': this._restart(); break;
      case 'sair': this._quit(); break;
      case 'replay-play': this.loop.simulating = !this.loop.simulating; break;
      case 'replay-velocidade': this.loop.timeScale = p.value || 1; break;
      case 'replay-camera': this.view.nextReplayCamera(); break;
      case 'replay-sair': this._closeReplay(); break;
      default:
    }
  }

  // ───────────── navegação ─────────────

  goHome() {
    this._leaveWave();
    this.state = 'inicio'; this.ctx = null; this._settingsFrom = null;
    this.audio.setScene('menu');
    this.audio.music.play(this._track('menu'));
    this.ui.show('inicio', this._homeData());
    this._syncMenuCamera();
    // Uma vez por sessão: o navegador não guarda nada, ou o que estava guardado não pôde ser lido.
    if (this.profile.storageDown) this._warnSave();
    else if (this.profile.storageRepaired && !this._lostWarned) { this._lostWarned = true; this.ui.toast(SAVE_LOST_TEXT, 'erro'); }
  }

  _resetProgress() {
    const wasPaused = this.state === 'pausa';
    if (wasPaused) this._pauseWake();
    const ok = this.profile.reset();
    this._applySettings();
    this.ui.toast(ok ? 'Progresso apagado' : 'Progresso apagado nesta sessão (o navegador não deixou gravar)', ok ? 'info' : 'erro');
    this.goHome();
  }

  _go(to) {
    this.audio.ui('toque');
    if (this.state !== 'pausa' && this.run && this.run.kind !== 'showcase') { this._leaveWave(); this.audio.setScene('menu'); }
    switch (to) {
      case 'praias': this.state = 'praias'; this.pendingMode = 'livre'; this.ui.show('praias', this._beachesData()); break;
      case 'bateria': this.state = 'praias'; this.pendingMode = 'bateria'; this.ui.show('praias', this._beachesData()); break;
      case 'quiver': this.state = 'quiver'; this.ui.show('quiver', this._quiverData()); break;
      case 'ajustes': this._settingsFrom = this.state; if (this.state !== 'pausa') this.state = 'ajustes'; this.ui.show('ajustes', this._settingsData()); break;
      case 'treino': this.state = 'treino'; this.ui.show('treino', { lessons: lessonViews(this.profile.lessons, this.profile.settings.scheme) }); break;
      case 'campeonato': this.state = 'campeonato'; this.ui.show('campeonato', { champ: this._champView() }); break;
      case 'desafio': this.state = 'desafio'; this.ui.show('desafio', { daily: this._dailyView(dailyChallenge()) }); break;
      case 'recordes': this.state = 'recordes'; this.ui.show('recordes', this._recordsData()); break;
      default: this.goHome();
    }
    this._syncMenuCamera();
  }

  /** Atrás dos menus: na seleção de praias a câmera vai para o line-up, olhando a areia; nas outras telas, o plano aberto. */
  _menuCamera() { return this.state === 'praias' ? 'praia' : 'menu'; }
  _syncMenuCamera() { if (this.run && this.run.kind === 'showcase') this.view.setCamera(this._menuCamera()); }

  _back() {
    if (this._settingsOverPause()) {
      this._settingsFrom = null;
      this.ui.hide();
      this.ui.overlay('pausa', this._pauseData());
      this._pauseDraw = 2;
      return;
    }
    this.goHome();
  }

  _selectBeach(id) {
    if (!BEACH_BY_ID[id]) return;
    this.profile.beachId = id; this.profile.save();
    this._refreshBeach();
  }

  _refreshBeach() {
    const b = this.profile.beach;
    this.view.setBeach(b, this.profile.conditionsFor(b.id));
    this._startShowcase();
    this.ui.patch(this._beachesData());
  }

  // ───────────── dados das telas ─────────────

  _beachView(b) { return { ...b, record: this.profile.recordView(b.id), thumb: THUMBS.has(b.id) ? `assets/praias/${b.id}.jpg` : undefined }; }

  _homeData() {
    const p = this.profile, b = p.beach;
    return {
      profile: p.view(), beach: this._beachView(b), conditions: p.conditionsFor(b.id),
      daily: this._dailyView(dailyChallenge()), champ: this._champView(),
      surfer: p.surfer, board: p.board, storage: this._storageData(),
    };
  }

  _beachesData() {
    const p = this.profile, b = p.beach, cond = p.conditionsFor(b.id);
    const pick = (list, allowed) => list.filter((x) => !allowed || allowed.includes(x.id));
    return {
      regions: REGIONS, beaches: BEACHES.map((x) => this._beachView(x)), selected: b.id, conditions: cond,
      mode: this.pendingMode || 'livre', difficulty: p.settings.difficulty, difficulties: DIFFICULTIES,
      options: {
        sizes: SIZES, winds: WINDS, tides: pick(TIDES, b.tides), hours: pick(HOURS, b.hours),
        sides: SIDES.map((s) => ({ ...s, disabled: (s.id === 'esquerda' && b.leftShare < 0.06) || (s.id === 'direita' && b.leftShare > 0.94) })),
      },
    };
  }

  _quiverData() {
    const p = this.profile;
    return {
      surfers: SURFERS.map((s) => ({ ...s, locked: false, growth: p.growth })),
      boards: BOARDS.map((b) => ({ ...b, locked: !p.boardUnlocked(b.id), unlockText: p.boardUnlocked(b.id) ? null : `Libera no nível ${b.unlock.level}` })),
      surferId: p.surferId, boardId: p.boardId, profile: p.view(),
    };
  }

  _settingsData() {
    return {
      settings: { ...this.profile.settings }, schemes: SCHEMES, grips: GRIPS, difficulties: DIFFICULTIES,
      tracks: [{ id: 'auto', name: 'Automática' }, ...this.audio.music.list()], fromGame: this._settingsFrom === 'pausa',
      storage: this._storageData(),
    };
  }

  _recordsData() {
    const p = this.profile;
    return {
      records: BEACHES.filter((b) => p.recordView(b.id)).map((b) => ({ beach: b, ...p.records[b.id] })),
      bestWaves: p.bestWaves.filter((w) => playable(w)).map((w) => ({
        id: w.id, beach: BEACH_BY_ID[w.beachId], points: w.points, nota: w.nota, dateText: dayText(w.date), tricks: w.tricks || [],
      })),
    };
  }

  _champView() {
    const p = this.profile;
    if (!p.champ) p.champ = newChampionship(1, p.settings.difficulty);
    const v = champView(p.champ, p.surfer.name);
    // Bateria em andamento guardada no perfil: a tela pode dizer "continuar a bateria (onda 3 de 5)".
    const h = p.champ.heat;
    v.heat = h && (h.waves.length || h.open) ? { wavesDone: Math.min(5, h.waves.length + (h.open ? 1 : 0)), wavesTotal: 5, interrupted: !!h.open } : null;
    return v;
  }

  _dailyView(ch) { return dailyView(this.profile.daily, ch); }

  _applySettings() {
    const s = this.profile.settings;
    this.input.updateSettings({ scheme: s.scheme, roles: s.grip, leftHanded: s.lefty, invertY: s.invertY, sensitivity: s.sensitivity });
    this.audio.setVolumes({ music: s.volMusic, sfx: s.volSfx, ambience: s.volAmbience });
    this.view.setOptions({ quality: s.quality, shake: s.cameraShake });
    this._pauseDraw = 2;
    if (this.state !== 'boot' && this.state !== 'abertura') this.audio.music.play(this._track(this.run && this.run.kind === 'live' ? 'surf' : 'menu'));
  }

  _track(moment) {
    const t = this.profile.settings.track;
    return t && t !== 'auto' ? t : this.audio.music.pick(moment, this.ctx ? this.ctx.beachId : this.profile.beachId);
  }

  // ═════════════════════════════ ondas ═════════════════════════════

  /** Botão SURFAR: da tela atual direto para a água. */
  _surfar() {
    const p = this.profile;
    if (this.state === 'desafio') return this._startDaily();
    const mode = this.state === 'praias' ? this.pendingMode || 'livre' : 'livre';
    if (mode === 'bateria') return this._startQuickHeat();
    this.ctx = { mode: 'livre', rules: 'arcade', beachId: p.beachId, cond: p.conditionsFor(p.beachId), session: newSession() };
    this._startWave();
  }

  _startDaily() {
    const ch = dailyChallenge();
    this.ctx = { mode: 'desafio', rules: ch.rules, beachId: ch.beachId, cond: ch.conditions, daily: ch, fixedSeed: ch.seed, session: newSession() };
    this.view.setBeach(BEACH_BY_ID[ch.beachId], ch.conditions);
    this._startWave();
  }

  _startLesson(id) {
    // As dicas saem no esquema de controle em uso (ver lessons.js).
    const def = lessonFor(id, this.profile.settings.scheme);
    if (!def) return;
    this.ctx = { mode: 'treino', rules: 'arcade', beachId: def.beachId, cond: def.cond, lessonDef: def, fixedSeed: def.seed, script: def.script, session: newSession(), difficulty: 'iniciante', boardId: def.boardId };
    this.view.setBeach(BEACH_BY_ID[def.beachId], def.cond);
    this._startWave();
  }

  _startQuickHeat() {
    const p = this.profile, beach = p.beach;
    const level = { iniciante: 10, intermediario: 6, avancado: 3, profissional: 0 }[p.settings.difficulty] ?? 6;
    const seed = hashSeed(`rapida|${this._sessionSeed}|${this._waveCount++}`);
    const rival = RIVALS[(level + (seed % 4)) % RIVALS.length];
    const heat = new Heat({ title: `Bateria · ${beach.name}`, beachId: beach.id, rivals: [rival], seed, boost: HEAT_BOOST[p.settings.difficulty] ?? 0, playerName: p.surfer.name });
    this.ctx = { mode: 'bateria', rules: 'competitivo', beachId: beach.id, cond: p.conditionsFor(beach.id), heat, surfed: 0, session: newSession() };
    this.state = 'bateria';
    this.ui.show('bateria', { heat: heat.view() });
  }

  _startChampHeat() {
    const p = this.profile;
    if (!p.champ || p.champ.done) p.champ = newChampionship((p.champ ? p.champ.season : 0) + 1, p.settings.difficulty);
    const c = p.champ;
    const heat = champHeat(c, p.surfer.name);
    // Bateria já começada (o jogador saiu no meio, fechou o jogo ou recarregou a página): continua de
    // onde parou. A onda que estava na água quando o jogo fechou foi gasta: conta como nota zero.
    let interrupted = false;
    if (c.heat) {
      heat.restore(c.heat.waves);
      if (c.heat.open && !heat.finished) { heat.submit(0); interrupted = true; }
    }
    const beach = BEACH_BY_ID[heat.beachId];
    const cond = conditionsOfTheDay(beach, `circuito|${c.season}|${c.stage}`);
    this.ctx = { mode: 'campeonato', rules: 'competitivo', beachId: beach.id, cond, heat, surfed: c.heat ? c.heat.surfed || 0 : 0, session: newSession() };
    this._syncChampHeat(false);
    this.view.setBeach(beach, cond);
    this.state = 'bateria';
    this.ui.show('bateria', { heat: heat.finished ? this._closeHeat() : heat.view() });
    if (interrupted) this.ui.toast('A onda interrompida contou como nota zero.', 'info');
    p.save();
  }

  /** Campeonato: guarda a bateria no perfil (notas já dadas, se há onda na água, ondas surfadas de verdade). */
  _syncChampHeat(open) {
    const ctx = this.ctx, c = this.profile.champ;
    if (!ctx || ctx.mode !== 'campeonato' || !c || ctx.heatApplied) return;
    c.heat = { waves: ctx.heat.me.waves.slice(), open: !!open, surfed: ctx.surfed || 0 };
  }

  /** A onda em andamento de uma bateria deixa de valer: conta como nota zero. */
  _spendWave() {
    const ctx = this.ctx, run = this.run;
    if (!ctx || !ctx.heat || !run || run.kind !== 'live' || run.spent) return false;
    run.spent = true;
    ctx.heat.submit(0);
    this._syncChampHeat(false);
    if (ctx.mode === 'campeonato') this.profile.save();
    return true;
  }

  /** Botão da tela de bateria: próxima onda, ou encerrar a bateria. */
  _heatNext() {
    const ctx = this.ctx;
    if (!ctx || !ctx.heat) return this.goHome();
    if (!ctx.heat.finished) return this._startWave();
    if (ctx.mode === 'campeonato') { this._leaveWave(); this.state = 'campeonato'; this.ui.show('campeonato', { champ: this._champView() }); } else this.goHome();
  }

  /** Botão MAIS UMA ONDA do resultado. */
  _again() {
    const ctx = this.ctx;
    if (!ctx) return this._surfar();
    if (ctx.heat) {
      if (ctx.heat.finished) { this.state = 'bateria'; this.ui.show('bateria', { heat: ctx.heat.view() }); return; }
    }
    this._startWave();
  }

  /** Reiniciar a onda (menu de pausa). Só existe com uma onda na água. */
  _restart() {
    const ctx = this.ctx;
    if (!ctx || (this.state !== 'surf' && this.state !== 'pausa')) return;
    // Em bateria, reiniciar gasta a onda: conta como nota zero.
    if (ctx.heat) {
      this._spendWave();
      if (ctx.heat.finished) { this._leaveWave(); this.state = 'bateria'; this.ui.overlay(null); this.ui.show('bateria', { heat: this._closeHeat() }); return; }
    }
    this._startWave();
  }

  _quit() {
    this.ui.overlay(null);
    if (this.state === 'pausa' && this.ctx && this.ctx.mode === 'campeonato') { this._leaveWave(); this.state = 'campeonato'; this.ctx = null; this.ui.show('campeonato', { champ: this._champView() }); return; }
    this.goHome();
  }

  /** Começa uma onda no contexto atual. Do toque à água em um quadro. */
  _startWave() {
    const ctx = this.ctx, p = this.profile;
    if (ctx.heat && ctx.heat.finished) return this._again();
    const seed = ctx.fixedSeed ?? (ctx.heat ? ctx.heat.nextWaveSeed : hashSeed(`livre|${this._sessionSeed}|${this._waveCount++}`));
    const meta = newWaveMeta({ beachId: ctx.beachId, cond: ctx.cond, seed, profile: p, rules: ctx.rules, difficulty: ctx.difficulty, boardId: ctx.boardId, script: ctx.script });
    const ride = buildRide(meta);
    // Plano de abertura: longo na primeira onda de cada sessão numa praia, curto nas seguintes
    // ("mais uma onda", reinício). Os controles valem desde o primeiro passo.
    const s = ctx.session;
    const intro = s && !s.opened ? INTRO_FIRST : INTRO_AGAIN;
    if (s) s.opened = true;
    this._pauseWake();
    this.run = {
      kind: 'live', meta, ride, log: new IntentLog(), tracker: new WaveTracker(), tail: 0, lesson: ctx.lessonDef ? ctx.lessonDef.start() : null, hint: -1, hintAt: -1,
      intro, cmdSteps: 0, spent: false, heatHud: ctx.heat ? ctx.heat.status() : null,
    };
    // Quem dá as dicas: a lição do treino ou, no surfe livre de quem nunca surfou, o treinador da primeira onda.
    const coach = !ctx.lessonDef && ctx.mode === 'livre' && !p.seen.coach;
    const coachDef = coach ? firstWave(p.settings.scheme) : null;
    this.run.guide = this.run.lesson || (coachDef ? coachDef.start() : null);
    this.run.guideDef = ctx.lessonDef || coachDef;
    this.count = null;
    this.loop.timeScale = 1; this.loop.simulating = true;
    this._setRide(ride, 'jogo', { intro });
    this.state = 'surf';
    this.ui.overlay(null); this.ui.hide();
    this.ui.hud.show({ mode: ctx.mode, rules: ctx.rules, scheme: p.settings.scheme, lefty: p.settings.lefty, intro });
    this.input.setPauseButton(this.ui.hud.pauseButton);
    this.input.reset(); this.input.setEnabled(true);
    this.audio.setScene('onda');
    this.audio.startRide(ride);
    this.audio.music.play(this._track('surf'));
    // Lição: o cartão com o objetivo fica na tela durante o plano de abertura; a primeira dica entra
    // quando a câmera chega. Treinador da primeira onda: nada por cima da abertura.
    if (ctx.lessonDef) this.ui.overlay('dica', { title: ctx.lessonDef.title, text: ctx.lessonDef.goalText, icon: ctx.lessonDef.icon, progress: 0 });
    else if (coach) { p.seen.coachWaves = (p.seen.coachWaves || 0) + 1; if (p.seen.coachWaves >= 3) p.seen.coach = true; }   // no máximo três ondas com dica
    // Campeonato: a onda está na água. Se o jogo fechar agora, ela já foi gasta (ver _startChampHeat).
    if (ctx.mode === 'campeonato') { this._syncChampHeat(true); p.save(); }
  }

  _leaveWave() {
    const run = this.run;
    if (run && run.kind === 'live') {
      // Campeonato: sair com a onda na água gasta a onda. A bateria fica guardada no perfil para continuar.
      const ctx = this.ctx;
      if (ctx && ctx.mode === 'campeonato' && this._spendWave()) {
        this.ui.toast('Você saiu no meio da onda: ela contou como nota zero.', 'info');
        if (ctx.heat.finished) this._closeHeat();
      }
      this.audio.endRide();
    }
    this._pauseWake();
    this.input.setEnabled(false);
    this.ui.hud.hide(); this.ui.overlay(null);
    this.loop.timeScale = 1; this.loop.simulating = true; this.count = null;
    if (!this.run || this.run.kind !== 'showcase') {
      this.view.setBeach(this.profile.beach, this.profile.conditionsFor(this.profile.beachId));
      this._startShowcase();
    }
  }

  /** A onda acabou: placar, recordes, XP, modos; depois a tela de resultado sobre o replay em câmera lenta. */
  _finishWave() {
    const run = this.run, ctx = this.ctx, p = this.profile;
    const date = dayKey();
    const w = run.tracker.result(run.ride.score, { rules: ctx.rules, date, seed: run.meta.seed });
    const replay = { meta: run.meta, log: run.log.encode() };
    this.lastReplay = { replay, title: BEACH_BY_ID[ctx.beachId].name, focus: w.bestMomentT };
    // Onda sem manobra nenhuma (quem não tocou na tela, quem só desceu reto) não rende XP nem recorde.
    const real = surfed(w);
    const save = ctx.mode !== 'treino';
    if (save) w.newRecord = p.recordWave(ctx.beachId, w, replay) && real;

    const s = ctx.session;
    s.waves++; s.total += w.points; if (w.points > s.best) s.best = w.points; if ((w.nota || 0) > s.bestNota) s.bestNota = w.nota;

    let xp = real ? w.points / 50 + (w.nota || 0) * 10 + (w.newRecord ? 80 : 0) : 0;
    const data = { mode: ctx.mode, rules: ctx.rules, beach: this._beachView(BEACH_BY_ID[ctx.beachId]), wave: w, session: { waves: s.waves, best: s.best, bestNota: s.bestNota, total: s.total }, heat: null, daily: null, lesson: null };

    if (ctx.heat) {
      if (real) ctx.surfed = (ctx.surfed || 0) + 1;
      run.spent = true;
      ctx.heat.submit(w.nota || 0);
      this._syncChampHeat(false);
      const fin = ctx.heat.finished;
      // O bônus de fim de bateria é de quem surfou: inteiro com duas ondas de verdade, metade com uma, nada sem nenhuma.
      const share = Math.min(1, (ctx.surfed || 0) / 2);
      data.heat = fin ? this._closeHeat() : ctx.heat.view();
      if (fin) xp += (data.heat.advanced ? 220 : 60) * share;
    }
    if (ctx.daily) {
      const r = submitDaily(p.daily, ctx.daily, w);
      if (r.firstTime) { xp += 350; this.ui.toast('Desafio do dia cumprido', 'conquista'); }
      data.daily = this._dailyView(ctx.daily);
    }
    if (run.lesson) {
      const stars = run.lesson.stars();
      const before = p.lessons[ctx.lessonDef.id] || 0;
      if (stars > before) { p.lessons[ctx.lessonDef.id] = stars; xp += 120 * (stars - before); }
      data.lesson = { id: ctx.lessonDef.id, title: ctx.lessonDef.title, stars, done: stars > 0, next: nextLesson(ctx.lessonDef.id) };
      xp *= 0.5;
    }
    data.xp = p.addXp(xp);
    if (ctx.mode === 'campeonato' && p.champ) p.champ.xpEarned = (p.champ.xpEarned || 0) + data.xp.gained;
    p.save();
    data.storage = this._storageData();

    this.audio.endRide(); this.audio.setScene('resultado');
    if (w.newRecord) this.audio.ui('recorde');
    this.input.setEnabled(false);
    this.ui.hud.hide(); this.ui.overlay(null);
    this.state = 'resultado';
    this._resultData = data;
    this.ui.show('resultado', data);
    this._backgroundReplay(replay, w.bestMomentT);
  }

  /** Fecha a bateria: aplica no campeonato, se for o caso, e devolve a visão final. */
  _closeHeat() {
    const ctx = this.ctx, p = this.profile;
    const v = ctx.heat.view();
    if (ctx.mode === 'campeonato' && !ctx.heatApplied) {
      ctx.heatApplied = true;
      const c = p.champ;
      c.surfed = (c.surfed || 0) + (ctx.surfed || 0);
      c.heat = null;
      const out = advanceChampionship(c, v);
      if (out.stageDone) {
        const stage = CIRCUIT[c.results[c.results.length - 1].stage];
        this.ui.toast(out.placing === 1 ? `Campeão do ${stage.name}!` : `${out.placing}º lugar no ${stage.name}`, 'conquista');
        // XP de etapa é de quem surfou: etapa "disputada" só com reinícios (ou sem tocar na tela) não rende nada.
        out.xp = out.surfed >= 2 ? p.addXp(out.placing === 1 ? 600 : out.placing <= 3 ? 300 : 120).gained : 0;
        c.xpEarned = (c.xpEarned || 0) + out.xp;
      }
      v.stage = out;
      p.save();
    }
    return v;
  }

  // ═════════════════════════════ replay e vitrine ═════════════════════════════

  /**
   * Monta o replay de uma onda gravada. `focus` (s de onda) é onde a reprise começa: a simulação
   * avança sem desenhar até 2,4 s antes dele, em fatias de SKIP_PER_FRAME passos por quadro
   * (`_replaySkip`), para a tela de resultado não engasgar no quadro em que aparece.
   */
  _makeReplayRun(replay, focus) {
    const ride = buildRide(replay.meta);
    const player = new IntentPlayer(replay.log);
    const run = { kind: 'replay', meta: replay.meta, ride, player, loop: false, focus: 0, skip: 0 };
    run.skip = run.focus = Math.max(0, Math.min(player.length - 1, Math.round(((focus || 0) - 2.4) / DT)));
    return run;
  }

  /**
   * Avança o replay, sem desenhar nem tocar som, até o ponto de início: uma fatia por quadro
   * (`all`: tudo de uma vez, para os testes e a captura de vídeo). Enquanto avança, a cena continua
   * mostrando o último quadro da onda anterior; a troca acontece quando chega.
   */
  _replaySkip(run, all = false) {
    const ride = run.ride, player = run.player;
    let n = all ? run.skip : Math.min(run.skip, SKIP_PER_FRAME);
    run.skip -= n;
    while (n-- > 0) { ride.step(player.next(this._it)); ride.drainEvents(); }
    if (run.skip === 0 && this.run === run) this._setRide(run.ride, 'replay');
  }

  /** Atrás da tela de resultado: a onda que acabou de ser surfada, em câmera lenta, em laço. */
  _backgroundReplay(replay, focus) {
    const run = this.run = this._makeReplayRun(replay, focus);
    run.loop = true; run.replay = replay; run.focusT = focus;
    if (run.skip === 0) this._setRide(run.ride, 'replay');     // senão, _replaySkip troca a cena quando chegar
    this.loop.timeScale = 0.45; this.loop.simulating = true;
  }

  _openReplay(id) {
    let item = null;
    if (id) { const e = this.profile.bestWaves.find((w) => w && w.id === id); if (e && playable(e)) item = { replay: e.replay, title: BEACH_BY_ID[e.beachId].name, focus: 0 }; } else item = this.lastReplay;
    if (!item) { this.ui.toast('Replay indisponível', 'erro'); return; }
    this.returnTo = this.state; this._returnData = null;
    const meta = item.replay.meta;
    this.view.setBeach(BEACH_BY_ID[meta.beachId], meta.cond);
    this.run = this._makeReplayRun(item.replay, 0);          // do começo: nada a avançar
    this._setRide(this.run.ride, 'replay');
    this.loop.timeScale = 1; this.loop.simulating = true;
    this.state = 'replay';
    this._replayScreen = this.ui.current;
    this.ui.hide();
    this.ui.overlay('replay', { title: item.title });
    this.audio.setScene('replay'); this.audio.startRide(this.run.ride);
  }

  _replayEnded(run) {
    if (run.loop) { this._backgroundReplay(run.replay, run.focusT); return; }
    this.loop.simulating = false;       // replay aberto pelo jogador: para no último quadro
  }

  _closeReplay() {
    if (this.state !== 'replay') return;
    this.audio.endRide();
    this.ui.overlay(null);
    this.loop.timeScale = 1; this.loop.simulating = true;
    if (this.returnTo === 'resultado' && this.lastReplay) {
      this.state = 'resultado'; this.audio.setScene('resultado');
      this.ui.show('resultado', this._resultData);
      this._backgroundReplay(this.lastReplay.replay, this.lastReplay.focus);
      return;
    }
    this.run = null;
    this.view.setBeach(this.profile.beach, this.profile.conditionsFor(this.profile.beachId));
    this._startShowcase();
    this._go('recordes');
  }

  /** Troca a onda em cena: malha, câmera e a aparência de quem está na água. */
  _setRide(ride, camera, opts) {
    this.view.setRide(ride); this.view.setCamera(camera, opts);
    const rig = this.surferRig;
    if (!rig) return;
    const { surfer, board } = ride.look;
    rig.setLook({ ...surfer.look, stance: surfer.stance, board: { model: board.model, colors: board.colors, size: board.size } });
    rig.reset();
  }

  /** Vitrine: um bot surfando a praia selecionada atrás dos menus. */
  _startShowcase() {
    const p = this.profile;
    const seed = hashSeed(`vitrine|${this._sessionSeed}|${this._waveCount++}`);
    const meta = newWaveMeta({ beachId: p.beachId, cond: p.conditionsFor(p.beachId), seed, profile: p, rules: 'arcade', difficulty: 'iniciante' });
    const ride = buildRide(meta);
    this.run = { kind: 'showcase', meta, ride, bot: this.makeBot ? this.makeBot(ride, 'vitrine', seed) : null, tail: 0 };
    this._setRide(ride, this._menuCamera());
    this.loop.timeScale = 1;
  }

  // ═════════════════════════════ HUD ═════════════════════════════

  _hudFrame(run) {
    const s = run.ride.state, sc = run.ride.score, h = this._hud, ctx = this.ctx;
    h.phase = s.phase;
    h.points = sc.points || 0; h.pending = sc.pending || 0; h.mult = sc.mult || 1; h.chain = sc.chain || 0; h.comboTime = sc.comboTime || 0;
    h.speed = Math.round((s.speedGround || s.speed) * KMH); h.speedNorm = clamp(s.speed / (2.7 * run.ride.wave.c), 0, 1);
    h.tube = !!s.covered && s.phase !== 'air'; h.tubeTime = s.tubeTime || 0;
    h.balance = s.balance;
    h.air = s.phase === 'air'; h.airTime = s.airTime; h.spin = Math.abs(s.spin) * 57.29578;
    h.progress = clamp(s.s / run.ride.wave.length, 0, 1);
    h.nota = ctx.rules === 'competitivo' ? sc.nota ?? 0 : null;
    // A situação da bateria não muda durante a onda: foi calculada uma vez, na largada (sem alocar por quadro).
    const hh = run.heatHud;
    h.wavesLeft = ctx.heat ? ctx.heat.wavesLeft : null;
    h.need = hh ? hh.need : null;
    h.heatLabel = hh ? hh.hudLabel : ''; h.heatValue = hh ? hh.hudValue : '';
    h.rescue = s.rescue || 0; h.waveLag = s.waveLag || 0;
    h.intro = run.intro > 0 ? run.intro : 0;
    return h;
  }

  _hudEvent(ev) {
    const hud = this.ui.hud;
    switch (ev.type) {
      case 'trick': hud.onEvent({ type: 'manobra', name: ev.name, points: Math.round(ev.points || 0), quality: ev.quality ?? 1, label: qualityLabel(ev.quality ?? 1) }); this._buzz(12); break;
      case 'combo':
        if (ev.banked === false) hud.onEvent({ type: 'combo-perdido', points: Math.round(ev.points || 0) });
        else hud.onEvent({ type: 'combo-fechado', points: Math.round(ev.points || 0), mult: ev.mult || 1, count: ev.count || 0 });
        break;
      case 'tubeIn': hud.onEvent({ type: 'tubo-entrou' }); break;
      case 'tubeOut': hud.onEvent({ type: 'tubo-saiu', time: ev.time || 0, clean: !!ev.clean }); break;
      // Avisos da onda. Além do texto, vão os dados para a interface desenhar como quiser:
      // kind 'ultima' (teto de 30 s: a onda acaba em `in` s, com o surfista em pé) | 'fechando' | 'espuma' |
      // 'tubo' | 'flip'; last = não há mais seção depois desta; in = segundos até acontecer;
      // push = a espuma empurrou de volta, com `window` s para voltar à face e `left` empurrões restantes.
      case 'warn': hud.onEvent({
        type: 'aviso', text: warnText(ev), kind: ev.last && ev.text === 'Última seção' ? 'ultima' : ev.kind || null,
        last: !!ev.last, in: ev.in > 0 ? ev.in : 0, push: !!ev.push, window: ev.window || 0, left: ev.left ?? null,
      }); break;
      case 'land': if ((ev.quality ?? 1) > 0) this._buzz(18); break;
      case 'wipeout': hud.onEvent({ type: 'queda', cause: wipeoutText(ev.cause) }); this._buzz(60); break;
      case 'end': hud.onEvent({ type: 'fim', reason: ev.reason, text: endText(ev.reason) }); break;
      default:
    }
  }

  _buzz(ms) {
    if (!this.profile.settings.haptics) return;
    try { if (navigator.vibrate) navigator.vibrate(ms); } catch { /* sem vibração neste aparelho */ }
  }

  _lessonTick(run) {
    // Plano de abertura: nenhuma dica nova por cima dele (a lição mostra só o cartão do objetivo).
    if (run.intro > 0) return;
    const l = run.guide, def = run.guideDef;
    const i = l.hintIndex();
    if (i !== run.hint) {
      run.hint = i;
      const h = l.hint();
      if (!h && !run.lesson) {            // treinador da primeira onda: cumpriu, some e não volta
        this.ui.overlay(null);
        this.profile.seen.coach = true; this.profile.save();
        return;
      }
      this.ui.overlay('dica', { title: def.title, text: h ? h.text : def.goalText, icon: h ? h.icon : def.icon, progress: l.progress() });
      run.hintAt = run.ride.state.t;
    } else if (!run.lesson && run.hintAt >= 0 && run.ride.state.t - run.hintAt > COACH_HINT_S) {
      // Treinador: a dica fica poucos segundos e sai da frente; a próxima entra quando esta for cumprida.
      this.ui.overlay(null);
      run.hintAt = -1;
    }
  }

  /** Testes: avança n passos de simulação sem desenhar (o estado visual alcança no quadro seguinte). */
  advance(steps) {
    if (this.run && this.run.skip > 0) this._replaySkip(this.run, true);
    for (let i = 0; i < steps; i++) this._step();
  }

  /** Captura de vídeo quadro a quadro: para o laço e produz exatamente um quadro de `dt` segundos. */
  manualFrame(dt = 1 / 60) {
    this.loop.stop();
    if (this.run && this.run.skip > 0) this._replaySkip(this.run, true);
    if (this.loop.simulating) {
      this._acc = (this._acc || 0) + dt * this.loop.timeScale;
      while (this._acc >= DT - 1e-9) { this._step(); this._acc -= DT; }
    }
    this._frame(dt);
  }

  /** Estado resumido para testes automatizados e para a captura de vídeo. */
  debug() {
    const run = this.run;
    return {
      state: this.state, ui: this.ui.current, counting: !!this.count, frozen: this.loop.frozen, simulating: this.loop.simulating,
      run: run ? { kind: run.kind, t: run.ride.state.t, phase: run.ride.state.phase, done: run.ride.done, points: run.ride.score ? run.ride.score.points : 0, beach: run.meta.beachId, side: run.meta.side } : null,
      mode: this.ctx ? this.ctx.mode : null, level: this.profile.level,
      pauses: this.input.counts.pause, freezes: this.input.counts.freeze,
    };
  }
}

function newSession() { return { waves: 0, best: 0, bestNota: 0, total: 0, opened: false }; }
/** Melhor onda que dá para rever: replay inteiro e gravado nesta versão da simulação. */
function playable(w) { return !!(w && w.replay && w.replay.meta && typeof w.replay.log === 'string' && w.replay.meta.v === SIM_VERSION && BEACH_BY_ID[w.beachId]); }
function warnText(ev) {
  if (ev.push && ev.left === 0) return 'A espuma te empurra: última chance de voltar para a face';
  return ev.text || 'Seção fechando';
}
function nextLesson(id) { const i = LESSONS.findIndex((l) => l.id === id); return i >= 0 && i < LESSONS.length - 1 ? LESSONS[i + 1].id : null; }
