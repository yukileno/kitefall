// Loads the packs written by pack_assets.mjs. Each file becomes usable as soon as its own bytes have
// arrived, not when the whole pack is done. No dependencies; runs in browsers and in Node 18+.

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class StagedLoader {
  constructor(manifestUrl, { fetch: f = globalThis.fetch.bind(globalThis), tries = 4, retryMs = 700, stallMs = 15000, onProgress } = {}) {
    Object.assign(this, { manifestUrl, fetch: f, tries, retryMs, stallMs, onProgress });
    this.files = new Map(); this.packs = new Map(); this.running = new Map(); this.queue = []; this.pumping = false; this.log = [];
  }

  async open() {
    const bytes = await this.#retry(() => this.#download(this.manifestUrl, { cache: 'no-cache' }), 'manifest');
    const manifest = JSON.parse(new TextDecoder().decode(bytes));
    if (manifest.version !== 1) throw new Error('Unknown manifest version');
    this.base = this.manifestUrl.replace(/[^/]*$/, '');
    for (const p of manifest.packs) {
      this.packs.set(p.name, { ...p, got: 0 });
      for (const f of p.files) {
        const slot = { ...f, pack: p.name, done: false }; slot.promise = new Promise((ok, no) => { slot.ok = ok; slot.no = no; });
        slot.promise.catch(() => {});                      // reported to whoever asks for the file
        this.files.set(f.name, slot);
      }
    }
    return this;
  }

  packsOf(stage) { return [...this.packs.values()].filter((p) => p.stage === stage).map((p) => p.name); }

  // Load everything a stage needs, in parallel. Await this before showing the title screen.
  stage(stage) { return Promise.all(this.packsOf(stage).map((n) => this.pack(n))); }

  // Load later stages one pack at a time, so they never compete with the game for bandwidth.
  background(...stages) {
    for (const n of stages.flatMap((s) => this.packsOf(s))) if (!this.running.has(n) && !this.queue.includes(n)) this.queue.push(n);
    this.#pump();
  }

  // One file. If its pack has not started yet, it jumps the background queue.
  file(name) {
    const f = this.files.get(name);
    if (!f) return Promise.reject(new Error(`Not in the manifest: ${name}`));
    if (!f.done) this.pack(f.pack).catch(() => {});
    return f.promise;
  }

  pack(name) {
    if (!this.running.has(name)) {
      if (!this.packs.has(name)) return Promise.reject(new Error(`Unknown pack: ${name}`));
      const job = this.#loadPack(this.packs.get(name)); job.catch(() => {});
      this.running.set(name, job);
    }
    return this.running.get(name);
  }
  // After a failure: forget it, so the next request tries again (use this behind a "retry" button).
  reset(name) {
    this.running.delete(name);
    for (const f of this.files.values()) if (f.pack === name && !f.done) { f.promise = new Promise((ok, no) => { f.ok = ok; f.no = no; }); f.promise.catch(() => {}); }
  }

  // 0..1 by bytes. Uses manifest sizes: Content-Length is wrong or missing once the host compresses.
  progress(stage) {
    let got = 0, all = 0;
    for (const n of this.packsOf(stage)) { const p = this.packs.get(n); got += Math.min(p.got, p.bytes); all += p.bytes; }
    return all ? got / all : 1;
  }

  async #pump() {
    if (this.pumping) return; this.pumping = true;
    while (this.queue.length) { const n = this.queue.shift(); try { await this.pack(n); } catch (e) { this.log.push(`background ${n}: ${e.message}`); } }
    this.pumping = false;
  }

  async #loadPack(pack) {
    let at = 0;                                            // index of the next incomplete file
    try {
      await this.#retry(async () => {
        const first = at; let need = pack.files[at], have = [], size = 0, skip = pack.files.slice(0, first).reduce((s, f) => s + f.bytes, 0);
        pack.got = skip;
        await this.#download(this.base + pack.url, { priority: pack.stage === 'later' ? 'low' : 'auto' }, async (chunk) => {
          if (skip) { const cut = Math.min(skip, chunk.length); skip -= cut; chunk = chunk.subarray(cut); }
          pack.got += chunk.length; this.onProgress?.(pack.stage, this.progress(pack.stage), pack.name);
          while (need && size + chunk.length >= need.bytes) {
            const cut = need.bytes - size; have.push(chunk.subarray(0, cut)); chunk = chunk.subarray(cut);
            await this.#finish(need, join(have, need.bytes)); have = []; size = 0; need = pack.files[++at];
          }
          if (need && chunk.length) { have.push(chunk); size += chunk.length; }
        });
        while (need?.bytes === 0) { await this.#finish(need, new Uint8Array()); need = pack.files[++at]; } // empty last file
        if (need) throw new Error(`${pack.url} ended early`);
      }, pack.name, Math.min(2, this.tries));
    } catch (e) {
      // The pack itself is unavailable (blocked, truncated, replaced by a new release): fetch what is left one by one.
      this.log.push(`${pack.name}: ${e.message}; falling back to single files`);
      for (; at < pack.files.length; at++) {
        const f = pack.files[at], slot = this.files.get(f.name);
        try { slot.done = true; slot.ok(await this.#retry(() => this.#download(this.base + f.single), f.name)); }
        catch (err) { slot.done = false; for (const g of pack.files.slice(at)) this.files.get(g.name).no(err); throw err; }
      }
      pack.got = pack.bytes; this.onProgress?.(pack.stage, this.progress(pack.stage), pack.name);
    }
  }

  async #finish(f, bytes) {
    const slot = this.files.get(f.name); let out = bytes;
    if (f.gzip) out = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    if (f.gzip && out.length !== f.raw) throw new Error(`${f.name} is damaged`);
    slot.done = true; slot.ok(out);
  }

  // Rejects on HTTP errors, on an HTML page in place of data, and when no byte arrives for stallMs.
  async #download(url, init = {}, onChunk) {
    const stop = new AbortController(); let timer;
    const alive = () => { clearTimeout(timer); timer = setTimeout(() => stop.abort(new Error(`no data for ${this.stallMs} ms: ${url}`)), this.stallMs); };
    try {
      alive();
      const res = await this.fetch(url, { ...init, signal: stop.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${url}`);
      // Single-page hosting answers a missing file with index.html and status 200.
      if (/text\/html/i.test(res.headers.get('content-type') ?? '')) throw new Error(`got a web page instead of ${url}`);
      const reader = res.body.getReader(), all = []; let size = 0;
      for (;;) {
        const { done, value } = await reader.read(); if (done) break;
        alive(); if (onChunk) await onChunk(value); else { all.push(value); size += value.length; }
      }
      return onChunk ? undefined : join(all, size);
    } catch (e) { stop.abort(); throw e; } finally { clearTimeout(timer); } // abort: a rejected download must not keep streaming
  }

  async #retry(job, label, tries = this.tries) {
    for (let i = 0; ; i++) {
      try { return await job(); }
      catch (e) { this.log.push(`${label} try ${i + 1}: ${e.message}`); if (i + 1 >= tries) throw e; await sleep(this.retryMs * 2 ** i * (0.8 + Math.random() * 0.4)); }
    }
  }
}

function join(parts, size) {
  if (parts.length === 1 && parts[0].length === size) return parts[0].slice(); // own copy: the network buffer is freed
  const out = new Uint8Array(size); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out;
}

// Run setup steps without freezing the page: yields whenever a slice has used its time budget.
export async function inSlices(steps, budgetMs = 6) {
  let t = performance.now();
  for (const step of steps) { await step(); if (performance.now() - t > budgetMs) { await sleep(0); t = performance.now(); } }
}

// Compile shaders before the first visible frame. Never let this block the start for good: some
// drivers take very long, and a slow first frame is better than a loading screen that never ends.
export async function warmUp(renderer, scene, camera, limitMs = 8000) {
  const done = await Promise.race([renderer.compileAsync(scene, camera).then(() => true, () => false), sleep(limitMs).then(() => false)]);
  renderer.render(scene, camera);                          // also uploads textures and buffers
  return done;
}

// Pick a variant once at start. Unknown values mean "assume an ordinary machine".
export function deviceTier() {
  const n = globalThis.navigator ?? {}, short = Math.min(globalThis.screen?.width ?? 1080, globalThis.screen?.height ?? 1080);
  if (n.connection?.saveData || /2g/.test(n.connection?.effectiveType ?? '')) return 'low';
  if (globalThis.matchMedia?.('(pointer: coarse)').matches || short < 720 || (n.deviceMemory ?? 8) <= 4) return 'mid';
  return 'high';
}
