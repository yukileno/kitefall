// 素材をまとめて持つ。題名までに要る物（島と人物、約6MB）を読み、舞台・人物・腕・落ちている物を用意する
import * as THREE from 'three'; import { Island } from './island.js'; import { readMeshes } from './skins.js'; import { StagedLoader, warmUp } from '../kit/staged-loader.js'; import { Loot } from './loot.js'; import { Gear } from './gear.js'; import { Actors } from './actors.js'; import { Arms } from './arms.js'; import { Turbines, Showcase, gunIcon, plainShape } from './scenery.js'; import { City } from './city.js'; import { WEAPON_IDS } from '../core/weapons.js';
const breathe = () => new Promise((r) => setTimeout(r, 0));
export class Assets {
  constructor(app) { this.app = app; }
  async load(step) {
    const app = this.app; this.loader = await new StagedLoader('assets/manifest.json', { onProgress: (s, p) => s === 'title' && step(p * 0.7) }).open(); await this.loader.stage('title');
    const get = this.get = async (n) => { const b = await this.loader.file(n); return b.buffer.byteLength === b.byteLength ? b.buffer : b.slice().buffer; };
    this.island = await new Island(app.renderer).load(get, (p) => step(0.7 + p * 0.2)); this.people = JSON.parse(new TextDecoder().decode(await get('people.json'))); this.meshes = readMeshes(this.people, await get('people.bin')); await breathe();
    app.scene.add(this.island.group); this.turbines = new Turbines(app.map, this.island); app.scene.add(this.turbines.group); this.city = new City(app.map, this.island); app.scene.add(this.city.group); this.shapes = {}; for (const id of WEAPON_IDS) { this.shapes[id] = plainShape(this.meshes[id + '_lo']); app.hud.icons[id] = gunIcon(this.meshes[id + '_lo']); } step(0.93); await breathe(); this.show = new Showcase(this); this.setQuality(app.quality); step(0.95);
  }
  async warm() { const { app } = this; this.show.set('title', app.settings.hero); this.show.update(1 / 60, 0, app.camera); this.update(0); await warmUp(app.renderer, app.scene, app.camera); await warmUp(app.renderer, app.stage.hands, app.stage.handsCamera); }
  // 裏で読む2段目（約6MB）。画質「高い」のときだけ。使えなくても遊べる
  background() { if (this.fineAsked || this.app.quality !== 'high' || navigator.connection?.saveData) return; this.fineAsked = true; this.loader.background('later'); this.island.prepareFine(this.get, () => new Promise((r) => setTimeout(r, 12))).catch((e) => console.info('細かい素材は使いません: ' + e.message)); }
  setQuality(q) { this.island?.setQuality(q); this.city?.setQuality(q); if (this.ready) this.background(); }
  update(dt) { if (this.island.fine?.length && this.app.state !== 'match') this.island.swapFine(); this.island.uniforms.uTime.value += dt; this.turbines.update(dt); this.island.sun.drawDynamic(this.app.scene, this.app.camera.position); }
  lightAt(x, y, z) { return this.island.lightAt(x, y, z, this.app.map.world); } gunShape(id) { return this.shapes[id]; }
  makeArms() { return new Arms(this.app, this); } makeActors(g) { return new Actors(g, this); } makeLoot(g) { return new Loot(g); } makeGear(g) { return new Gear(g); }
  stage(name, hero) { this.show?.set(name, hero ?? this.app.settings.hero); } idle(dt, t) { this.show.update(dt, t, this.app.camera); }
}
void THREE;
