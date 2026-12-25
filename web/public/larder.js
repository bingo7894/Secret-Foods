// Everything a chef can hold, baked from models/things.glb and models/poultry.glb. A plate is stacked from the parts that are on it, so what
// you see is exactly what you made.
import * as THREE from 'three';
import { BOAR, CHICK, COP, DEER, K, OCTO, P, PLATE, cutOf, grilledOf, isFill, isGadget, isPlate, rawOf } from '../shared/sim.js';
import { gadgetOf } from '../shared/gadgets.js';
import { bakeModel, merge } from './surfaces.js';
import { ware } from './wares.js';
import { filling, fillingPlate, isFillPlate } from './castle.js';
import { rideFood } from './rides.js';

const KIND = ['boar', 'deer', 'octo', 'cop', 'chick'];
const NAMES = {
  ...Object.fromEntries(KIND.flatMap((n, sp) => [[rawOf(sp), `raw_${n}`], [cutOf(sp), `cut_${n}`], [grilledOf(sp), `grl_${n}`]])),
  [K.LETTUCE]: 'lettuce', [K.TOMATO]: 'tomato', [K.CARROT]: 'carrot', [K.BUN]: 'bun',
  [K.CUT_LETTUCE]: 'cut_lettuce', [K.CUT_TOMATO]: 'cut_tomato', [K.CUT_CARROT]: 'cut_carrot',
  [K.BURNT]: 'burnt', [K.CAP]: 'cap', [K.ANTLER]: 'antler', [K.RADIO]: 'radio', [K.CASE]: 'case',
};
/** Rows of a burger from the plate up, how far each one sinks into the row below, and its size. */
const BURGER = [[P.BUN, 'bun_bottom', 0.012], [P.LETTUCE, 'in_lettuce', 0.02], [P.BOAR, 'grl_boar', 0.02], [P.DEER, 'grl_deer', 0.02], [P.OCTO, 'grl_octo', 0.02], [P.COP, 'grl_cop', 0.02], [P.CHICK, 'grl_chick', 0.02], [P.TOMATO, 'in_tomato', 0.012, 1.2], [P.CARROT, 'in_carrot', 0.012, 1.45]];
const BADGE = [[P.BOAR, 'top_boar', BOAR], [P.DEER, 'top_deer', DEER], [P.OCTO, 'top_octo', OCTO], [P.COP, 'top_cop', COP], [P.CHICK, 'top_chick', CHICK]];

export class Larder {
  constructor(models) {
    this.models = models;
    this.things = Object.fromEntries([models.things, models.poultry].flatMap((root) => root.children.map((only) => [only.name, { root, only }])));
    this.baked = new Map();
    this.made = new Map();
  }

  /** One thing by its name in the model file. */
  thing(name) {
    if (!this.baked.has(name)) {
      if (!this.things[name]) throw new Error(`no model called ${name}`);
      const { root, only } = this.things[name], g = bakeModel(root, { only });
      g.computeBoundingBox();
      this.baked.set(name, g);
    }
    return this.baked.get(name);
  }

  /** Something from the night shop, one metre long. */
  ware(id) {
    const key = `ware:${id}`;
    if (!this.baked.has(key)) this.baked.set(key, ware(id, this));
    return this.baked.get(key);
  }

  /** The geometry of an item kind. */
  item(k) {
    if (!this.made.has(k)) this.made.set(k, rideFood(k, (n) => this.thing(n)) || (isFill(k) ? filling(k) : isFillPlate(k) ? fillingPlate(k - PLATE, (n) => this.thing(n)) : isPlate(k) ? this.plate(k - PLATE) : k === K.SODA ? bakeModel(this.models.item_lure_soda) : isGadget(k) ? this.ware(gadgetOf(k)).clone().scale(0.36, 0.36, 0.36) : this.thing(NAMES[k])));
    return this.made.get(k);
  }

  /** Stack the parts in `mask` on a plate. */
  plate(mask) {
    const out = [this.thing('plate').clone()], rows = [];
    let top = this.thing('plate').boundingBox.max.y * 0.55;
    /** Put a thing on top of what is there. */
    const lay = (name, { sink = 0, x = 0, z = 0, turn = 0, scale = 1, stay = false } = {}) => {
      const g = this.thing(name).clone().scale(scale, scale, scale), box = this.thing(name).boundingBox, y = top - sink - box.min.y * scale;
      out.push(g.rotateY(turn).translate(x, y, z));
      rows.push(name);
      if (!stay) top = y + box.max.y * scale;
    };
    if (mask & P.BUN) {
      for (const [bit, name, sink, scale] of BURGER) if (mask & bit) lay(name, { sink, scale, turn: rows.length * 0.9 });
      const meat = BADGE.find(([bit]) => mask & bit);
      if (meat) { // closed only once there is something to close
        lay('bun_top', { sink: 0.015 });
        lay(meat[1], { sink: 0.03 });
      }
      return merge(out);
    }
    // A salad, or meat on a bed of leaves
    const base = top, meat = BADGE.find(([bit]) => mask & bit), leaves = !!(mask & P.LETTUCE);
    if (leaves) lay('on_lettuce', { stay: true });
    const bed = base + (leaves ? this.thing('on_lettuce').boundingBox.max.y * (meat ? 0.35 : 0.5) : 0);
    top = bed;
    if (meat) lay(`grl_${KIND[meat[2]]}`, { stay: true });
    const beside = !!meat && !leaves;
    if (mask & P.TOMATO) { top = beside ? base : bed; lay('on_tomato', { stay: true }); }
    if (mask & P.CARROT) { top = beside ? base : bed; lay('on_carrot', { stay: true }); }
    if (meat) { top = bed + this.thing(`grl_${KIND[meat[2]]}`).boundingBox.max.y; lay(meat[1], { sink: 0.03 }); }
    return merge(out);
  }
}

