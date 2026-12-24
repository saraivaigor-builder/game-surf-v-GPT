// Costura entre o jogo e os módulos de render e áudio. O jogo fala uma língua só (a deste arquivo);
// se um módulo ainda não tem um gancho, o remendo mora aqui e não espalhado pelo game.js.

const HOUR_FALLBACK = { amanhecer: 'manha', manha: 'manha', 'meio-dia': 'meio-dia', tarde: 'tarde', 'por-do-sol': 'tarde', noite: 'nublado' };
const QUALITY = { auto: 'auto', baixa: 'baixo', media: 'medio', alta: 'alto', baixo: 'baixo', medio: 'medio', alto: 'alto' };
const REGION_TRACKS = {
  noronha: { menu: 'batuque-do-farol', surf: 'mare-mansa', resultado: 'areia-morna' },
  sp: { menu: 'areia-morna', surf: 'sol-na-varanda', resultado: 'mare-mansa' },
  rj: { menu: 'sol-na-varanda', surf: 'arrebentacao', resultado: 'areia-morna' },
};

/** @param {import('../render/view.js').GameView} view */
export function adaptView(view, { hours } = {}) {
  const knowsHour = (id) => !!(hours && hours[id]);
  return {
    raw: view,
    setBeach(beach, cond = {}) {
      const hora = knowsHour(cond.hour) ? cond.hour : HOUR_FALLBACK[cond.hour] || 'manha';
      view.setBeach(beach, { ...cond, hora });
    },
    setRide(ride) { view.setRide(ride); },
    /** `opts` vai inteiro para o render: `{ intro: segundos }` pede o plano de abertura (só em 'jogo'). */
    setCamera(mode, opts) { view.setCamera(mode, opts); },
    nextReplayCamera() { return typeof view.nextReplayCamera === 'function' ? view.nextReplayCamera() : null; },
    setOptions(o) {
      if (typeof view.setOptions === 'function') { view.setOptions({ ...o, quality: QUALITY[o.quality] || 'auto' }); return; }
      if (o.quality && typeof view.setQuality === 'function') view.setQuality(QUALITY[o.quality] || 'auto');
      if (o.shake != null && view.rig) view.rig.shakeScale = o.shake ? 1 : 0;
    },
    setSurfer(s) { view.setSurfer(s); },
    /**
     * @param {number} dt tempo de jogo do quadro (com câmera lenta e corte de buracos): anima a cena
     * @param {number} [dtGov] tempo REAL do quadro, sem corte nem câmera lenta: é o que o governador de
     *   qualidade deve medir. Na pausa o jogo manda 0 nos dois (e para de chamar depois de um quadro).
     */
    update(dt, dtGov = dt) { view.update(dt, dtGov); },
    onEvent(ev) { view.onEvent(ev); },
    resize() { view.resize(); },
    stats() { return view.stats(); },
  };
}

/** @param {ReturnType<import('../audio/engine.js').createAudio>} a @param {(id:string)=>string} regionOf */
export function adaptAudio(a, regionOf) {
  const has = (k) => typeof a[k] === 'function';
  let scene = '';
  const music = {
    play(id) { if (id && a.music.current() !== id) a.music.play(id); else if (id) a.music.play(id); },
    list() { return (a.music.list() || []).map((f) => ({ id: f.id, name: f.name || f.nome, style: f.style || f.estilo })); },
    pick(moment, beachId) {
      if (typeof a.music.pick === 'function') return a.music.pick(moment, beachId);
      const r = REGION_TRACKS[regionOf(beachId)] || REGION_TRACKS.rj;
      return r[moment] || r.menu;
    },
    current() { return a.music.current(); },
  };
  return {
    raw: a, music,
    unlock() { return a.unlock(); },
    setVolumes(v) { a.setVolumes(v.music, v.sfx, v.ambience); if (has('setVolumeMap')) a.setVolumeMap(v); },
    setScene(s) { if (s !== scene) { scene = s; a.setScene(s === 'replay' && !a.scenes?.includes?.('replay') ? 'onda' : s); } },
    startRide(ride) { if (has('startRide')) a.startRide(ride); if (has('setStereo')) a.setStereo(-ride.side); },
    endRide() { if (has('endRide')) a.endRide(); else a.frame(null, 0.016); },
    frame(state, dt) { a.frame(state, dt); },
    onEvent(ev) { a.onEvent(ev); },
    ui(name) { if (has('ui')) a.ui(name); else a.onEvent({ type: `ui:${name}` }); },
    /** `reason` separa quem pediu o silêncio ('app' = segundo plano, 'pausa' = pausa parada): só volta quando todos liberam. */
    suspend(reason = 'app') { a.suspend(reason); },
    resume(reason = 'app') { a.resume(reason); },
  };
}
