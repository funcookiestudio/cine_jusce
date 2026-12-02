// PeerJS FALSO para testes sem internet: duas páginas do MESMO contexto do navegador
// conversam por BroadcastChannel. Simula sinalização e canal de dados; NÃO simula WebRTC real,
// vídeo nem áudio. Tudo o que depende disto é classificado como SIMULADO.
(() => {
  const CH = 'fake-peerjs';
  const rnd = () => Math.random().toString(36).slice(2, 10);
  class Emitter {
    constructor() { this._h = {}; }
    on(e, f) { (this._h[e] = this._h[e] || []).push(f); return this; }
    emit(e, ...a) { (this._h[e] || []).slice().forEach(f => { try { f(...a); } catch (x) { console.error('fakepeer handler', e, x); } }); }
  }
  class Conn extends Emitter {
    constructor(peer, remote, id, metadata) {
      super(); this.peer = remote; this.metadata = metadata; this.open = false; this._p = peer; this._id = id; this.peerConnection = undefined;
    }
    send(d) { if (this.open) this._p._post({ t: 'data', to: this.peer, from: this._p.id, cid: this._id, d: JSON.parse(JSON.stringify(d)) }); }
    close() {
      if (!this.open) return; this.open = false;
      this._p._post({ t: 'close', to: this.peer, from: this._p.id, cid: this._id });
      this.emit('close'); this._p._conns.delete(this._id);
    }
  }
  class Call extends Emitter {
    constructor(peer, remote, id, metadata) { super(); this.peer = remote; this.metadata = metadata; this._p = peer; this._id = id; this.peerConnection = undefined; }
    answer() {}
    close() { this._p._post({ t: 'callclose', to: this.peer, from: this._p.id, cid: this._id }); this.emit('close'); }
  }
  window.Peer = class Peer extends Emitter {
    constructor(id) {
      super(); this.id = id || ('anon' + rnd()); this._ch = new BroadcastChannel(CH); this._conns = new Map(); this._calls = new Map();
      this.destroyed = false; this.disconnected = false;
      this._ch.onmessage = e => this._rx(e.data);
      // id já em uso? (outro Peer responde "taken")
      this._taken = false; this._post({ t: 'whois', id: this.id, from: this.id });
      setTimeout(() => { if (this._taken) { this.emit('error', { type: 'unavailable-id' }); } else { this.emit('open', this.id); } }, 60);
    }
    _post(m) { if (!this.destroyed) this._ch.postMessage(m); }
    connect(remote, opts = {}) {
      const cid = rnd(); const c = new Conn(this, remote, cid, opts.metadata); this._conns.set(cid, c);
      this._post({ t: 'connect', to: remote, from: this.id, cid, metadata: opts.metadata });
      c._timer = setTimeout(() => { if (!c.open) { this._conns.delete(cid); this.emit('error', { type: 'peer-unavailable' }); } }, 400);
      return c;
    }
    call(remote, stream, opts = {}) {
      const cid = rnd(); const k = new Call(this, remote, cid, opts.metadata); this._calls.set(cid, k);
      this._post({ t: 'call', to: remote, from: this.id, cid, metadata: opts.metadata }); return k;
    }
    reconnect() {}
    destroy() { for (const c of [...this._conns.values()]) c.close(); this.destroyed = true; try { this._ch.close(); } catch (_) {} }
    _rx(m) {
      if (this.destroyed) return;
      if (m.t === 'whois' && m.id === this.id && m.from !== this.id) { this._post({ t: 'taken', to: m.id }); return; }
      if (m.t === 'taken' && m.to === this.id) { this._taken = true; return; }
      if (m.to !== this.id) return;
      if (m.t === 'connect') {
        const c = new Conn(this, m.from, m.cid, m.metadata); this._conns.set(m.cid, c);
        this.emit('connection', c);
        setTimeout(() => { c.open = true; this._post({ t: 'ack', to: m.from, from: this.id, cid: m.cid }); c.emit('open'); }, 5);
      } else if (m.t === 'ack') {
        const c = this._conns.get(m.cid); if (!c) return; clearTimeout(c._timer); c.open = true; c.emit('open');
      } else if (m.t === 'data') { const c = this._conns.get(m.cid); if (c) c.emit('data', m.d); }
      else if (m.t === 'close') { const c = this._conns.get(m.cid); if (c) { c.open = false; this._conns.delete(m.cid); c.emit('close'); } }
      else if (m.t === 'call') { const k = new Call(this, m.from, m.cid, m.metadata); this._calls.set(m.cid, k); this.emit('call', k); }
      else if (m.t === 'callclose') { const k = this._calls.get(m.cid); if (k) k.emit('close'); }
    }
  };
})();
