// What the opening card of a level says about each new thing, and pictures of the real models for cards and orders.
import * as THREE from 'three';
import { K, BOAR, CHICK, DEER, OCTO, P, PLATE, RECIPES } from '../shared/sim.js';
import { part, uber } from './surfaces.js';
import { bolt, hookPost } from './castle.js';
import { burst, clownCar } from './fair.js';
import { Gore, Guts } from './butcher.js';
import { poseBot } from './machines.js';
import { Puppet, poseChef, poseCop, poseCupid, poseGuest, poseHang, poseInspector, poseOut, poseRaccoon } from './puppet.js';

export const NEWS = {
  job: ['Salads first', 'Most guests just want a salad. Chop vegetables, put them on a plate, serve. You may prepare before you open.'],
  knife: ['The secret recipe', 'Some orders need meat. Follow a guest who is alone, hold the knife key until the blade is up, then let go.'],
  stall: ['Restroom stall', 'Hide a body here when somebody comes. It wakes up after about 25 seconds, even if you take it out again.'],
  inspector: ['Health inspector', 'Guests who see food on the floor may call one. Every piece they find costs up to half a star. Pick it up in time!'],
  kinds: ['Never their own kind', 'Deer love boar, but no boar would ever order one. Every ticket shows which guest has to become dinner.'],
  deer: ['Deer', 'They see further than boars and keep looking around, even while they wash their face. Their meat makes the Venison Burger.'],
  soda: ['Chili soda', 'Three cans per shift. Serve one to a guest and they run to the restroom, or wait for their turn: only one fits in.'],
  rainbow: ['Rainbow Salad', 'Lettuce, tomato and carrot on one plate. Worth more than any other salad.'],
  chick: ['Time is money', 'In a hurry, but he pays well. On the phone he hardly sees a thing. His briefcase? Burn it, or cut it open on a chop board!'],
  hotline: ['Direct line', 'A chicken who sees too much calls the police on the spot, and then he runs. Stop him before they answer! A good throw cuts him off.'],
  alley: ['The alley is open', 'Guests now take breaks outside too, and the dumpster is a second place to hide a body.'],
  nosy: ['They get curious', 'Guests now get up to check what they saw for a moment, and they hate a raised knife. Work out of sight.'],
  warn: ['Word gets around', 'Guests go and look for a missing neighbour, and a witness shows everybody else where to look.'],
  throw: ['Good throw!', 'Hit a fleeing witness with anything you carry. They stop for two seconds, long enough for the knife.'],
  radio: ['Radio', 'No boar can resist it. Turn it on and every boar at a table heads outside.'],
  police: ['Space Police', 'Suspicion or an escaped witness brings an officer. Clean up in time, or strike from behind to make them dizzy, once.'],
  chute: ['Laundry chute', 'No stall in this diner. Drop a body into the chute and it lands right beside the processor.'],
  octo: ['Octo-folk', 'They pay the most. They leave two puddles instead of a hat.'],
  pair: ['Couples', 'If one stays away for about 20 seconds, the other one goes looking. Clean up before that.'],
  sign: ['Wet floor sign', 'Closes the restroom for 9 seconds. Guests on their way there turn back.'],
  spitter: ['Spitters', 'They spit on the floor from their seat. It is no evidence, but it slows you down until you wipe it up.'],
  shover: ['Shovers', 'They knock over any chef who stands in their way. Step aside or walk up from behind.'],
  belt: ['Conveyor belt', 'Everything on it rides to the east: bodies, food and chefs. Let it do the dragging.'],
  special: ['Officer Special', 'The first officer can be cooked, and everybody takes that dish. Burn the radio within 12 seconds! Later officers wear helmets.'],
  finale: ['Everything at once', 'Six guests, couples, police and every tool you know. Good luck, chef.'],
  cellar: ['The secret cellar', 'Drag a guest to the hook. There they never wake up. The laundry chute and the old well both lead down here.'],
  hotdog: ['What is inside?', 'Cut the guest on the hook open and pull out everything. Boars are full of sausages for the new Boar Hot Dog! Grind the rest.'],
  hook2: ['A second hook', 'Room for two. Hang one guest while you still work on the other. Nobody ever gets off a hook.'],
  platter: ['Hunter Platter', 'Deer are stuffed with fine sausages. Grill them, then add lettuce and carrot.'],
  noodles: ['Ink Noodles', 'Octo-folk are full of noodles, black as the night. The dearest dish on the menu.'],
  donuts: ['And officers?', 'Knock one out and hang them up to find out. Every officer who comes later would love some of it.'],
  ghost: ['Surprise: the castle ghost', 'It says BOO to one guest after the other. They freeze for five seconds and see nothing at all.'],
  thunder: ['Surprise: thunderstorm', 'With every clap of thunder all guests cover their eyes for two seconds. That is your moment!'],
  feast: ['Surprise: the king\'s feast', 'The king treats the whole hall: everybody wants a Rainbow Salad, and it pays half as much again.'],
  chair: ['The massage chair', 'Guests love it and shut their eyes. Pull the lever and they are fried to the bone. Nobody wakes up from that.'],
  thighs: ['Thunder Thighs', 'Two crispy thighs come off the chair, ready for the plate. Any guest will do. Mop up the ash that is left.'],
  fireworks: ['Surprise: fireworks', 'All guests look up for nine seconds and see nothing else. The police and the inspector still look at you.'],
  facial: ['The free facial', 'Under the cucumbers nobody sees a thing. Pull the lever, and the mask keeps the face. The rest never wakes up: hide it!'],
  crispy: ['Crispy Face', 'Take the face to the grill until it is golden, then add lettuce and tomato. It looks at whoever eats it.'],
  parade: ['Surprise: the clown parade', 'All guests turn to the street and stare. Strike behind their backs, even at a table! Officers do not care for clowns.'],
  mind: ['The mind reader', 'Guests shut their eyes and hope for good news. Pull the lever and a small saw takes off the lid. Then help yourself.'],
  blank: ['Nobody at home', 'Lid on, and back to the table. They see nothing, miss nobody, and eat and pay for any dish you put in front of them.'],
  thought: ['Food for Thought', 'Fry the brain and serve it with tomato and carrot. Any guest will do. Nobody has a second one, though.'],
  trance: ['Surprise: hypnosis', 'A spiral turns on the floor. Nobody sees anything else, and one or two guests walk to a ride all by themselves.'],
  streak: ['Happy streak', 'From the third happy guest in a row every meal pays extra. A slow order or a scream ends it. Nobody takes a dish they did not order.'],
  blackout: ['Surprise: blackout', 'The lights go out twice. Guests see almost nothing then, so you can even knock out somebody at a table.'],
  happy: ['Surprise: happy hour', 'Every dish pays half as much again, guests pour in, and the soda machine is filled up. Have plates ready!'],
  raccoon: ['Surprise: the raccoon', 'It steals from the floor. Leave it a hat and your evidence is gone. Leave it dinner and dinner is gone too.'],
  disco: ['Surprise: disco fever', 'Everybody dances and nobody looks, not even the police. Four happy guests in a row start it as well.'],
  tide: ['Surprise: high tide', 'The sea washes goo and lost hats away. It also takes your food, and bodies in the water wake up sooner.'],
  cupid: ['Surprise: Cupid', 'A guest falls in love with the chef. They pay double, but they will not take their eyes off you.'],
  critic: ['Surprise: the food critic', 'The guest with the tall hat sees further and waits less. Five stars bring $100, a bad review costs $60.'],
  zero: ['Surprise: zero gravity', 'Everything floats. Bodies weigh nothing, throws go far, and the belt stands still.'],
  howler: ['Surprise: the Howler', 'One guest turns into a hungry monster. Any three plates calm it down. Its howling makes the others impatient.'],
};

const SIZE = 224;
/**
 * Things in each picture: [geometry, posed puppet or group, x, y, z, turn, scale, tilt, colour of a glowing material].
 */
function scenes(view) {
  const { kinds, larder } = view, d = view.diner, item = (k) => larder.item(k);
  const posed = (kind, pose, o) => { const p = new Puppet(kind); pose(p, { T: 1.3, phase: 0.9, go: 0, ...o }); p.settle(1); return p; };
  const chef = (o, i = 0) => posed(kinds.chef[i], poseChef, { charge: 0, down: 0, ...o }), guest = (sp, pose = 'walk', o) => posed(kinds.guest[sp], poseGuest, { sp, pose, hurry: 0, huh: 0, ...o }), out = (sp) => posed(kinds.guest[sp], poseOut, {});
  const heart = [view.heartGeo, 0, 2.05, 0.2, 0, 1.5, 0, '#ff5fa2'], mad = (x) => [view.angerGeo, x, 1.8, 0.3, 0, 1.4, 0, '#ff2a1c'];
  const spit = (x, z, s) => [view.gooGeo, x, 0, z, 0.6, s, 0, '#c9e34a'], salad = item(PLATE + RECIPES.garden.parts);
  const { party } = view, thing = (n) => larder.thing(n), water = new THREE.CylinderGeometry(1.15, 1.15, 0.1, 40);
  const critic = () => { const p = guest(OCTO, 'happy'); party.dressCritic({ pup: p }, OCTO); return p; };
  const howler = () => { const p = guest(BOAR, 'howl', { mad: true }); party.dressWolf({ pup: p }, BOAR); return p; };
  /** Somebody on a hook, at x. pull: how much is out of them already. */
  const hung = (sp, x, z = 0, pull = 0) => {
    const p = new Puppet(kinds.body[sp]), g = new Gore(p, sp, view.itemMat), list = [[hookPost(), x, 0, z, 0, 1], [p, x - 0.24, 0.46, z + 0.16, 0.12, 1]];
    poseHang(p, { T: 1 + sp });
    p.settle(1);
    g.set({ T: 1, cut: pull > 0 ? 1 : 0, pull });
    if (pull > 0) {
      const guts = new Guts(sp, g.kit.link, view.itemMat);
      guts.lay(new THREE.Vector3(0, 0.5, 0.42), new THREE.Vector3(0.42, 0.62, 0.62), new THREE.Vector3(0.51, 0.02, 0.26), pull);
      list.push([guts.group, x - 0.24, 0.46, z + 0.16, 0, 1]);
    }
    return list;
  };
  /** Somebody who has been at the mind reader. */
  const blank = (sp, o) => { const p = guest(sp, 'blank', o), scars = view.rides.scars(p, sp, ['mind']); for (const n of ['Eyes', 'Open']) p.show(n, 0); p.settle(1); view.rides.wear(scars, 1.3, 1, { alive: true }); return p; };
  const sleeper = (sp, o) => { const p = guest(sp, 'spell', o); party.entrance({ pup: p }, sp, true, 1, true); p.settle(1); return p; };
  return {
    mind: () => [[view.rides.portrait('mind', DEER), 0, 0, 0, 0.25, 1]],
    blank: () => [[blank(BOAR), 0, 0, 0, 0.35, 1]],
    thought: () => [[item(PLATE + RECIPES.thought.parts), 0, 0, 0, 0.35, 1]],
    trance: () => [[sleeper(OCTO), -0.5, 0, -0.1, 0.45, 0.95], [sleeper(DEER), 0.55, 0, 0.1, 0.2, 0.95]],
    cellar: () => [...hung(BOAR, -0.35), [chef({ happy: true, T: 0.25 }), 0.95, 0, 0.35, -0.5, 0.85]],
    hotdog: () => [...hung(BOAR, -0.2, 0, 0.55), [item(PLATE + RECIPES.hotdog.parts), 0.98, 0, 0.75, 0.25, 1.5]],
    hook2: () => [...hung(DEER, -0.62), ...hung(BOAR, 0.72, 0.25)],
    platter: () => [[item(PLATE + RECIPES.platter.parts), 0, 0, 0, 0.35, 1]],
    noodles: () => [[guest(OCTO, 'happy'), -0.45, 0, -0.1, 0.35, 0.95], [item(PLATE + RECIPES.noodles.parts), 0.55, 0, 0.5, 0, 2]],
    donuts: () => [...hung(3, -0.3), [item(K.DONUT), 0.75, 0.15, 0.5, 0.3, 2.2, 0.6]],
    ghost: () => [[party.ghostGeo, -0.5, 0.35, 0.1, 0.5, 1], [guest(BOAR, 'fright'), 0.62, 0, 0, -0.5, 0.95]],
    thunder: () => [[bolt(), -0.75, 1.0, -0.2, 0.25, 1.15, 0, '#ffd23f'], [guest(DEER, 'cover'), 0.3, 0, 0, -0.1, 0.95]],
    feast: () => [[item(PLATE + RECIPES.rainbow.parts), -0.62, 0, 0.35, 0.3, 1.7], [guest(BOAR, 'happy'), 0.3, 0, -0.2, 0.1, 0.95], [view.heartGeo, -0.62, 1.1, 0.3, 0, 1.2, 0, '#ffb01f']],
    chair: () => [[view.rides.portrait('chair', BOAR), 0, 0, 0, 0.4, 1]],
    thighs: () => [[item(PLATE + RECIPES.thighs.parts), 0, 0, 0, 0.35, 1]],
    fireworks: () => [[guest(DEER, 'gaze'), 0, 0, 0, 0.3, 0.95], [burst(), -0.95, 1.35, -0.5, 0, 0.55, 0, '#ff4f86'], [burst(), 0.95, 1.6, -0.5, 0.4, 0.7, 0, '#ffb01f'], [burst(), -0.1, 2.35, -0.9, 0.8, 0.45, 0, '#28b6e8']],
    chick: () => [[guest(CHICK, 'walk', { phone: 1, loud: true, go: 0.5 }), -0.3, 0, 0, 0.35, 1], [item(PLATE + RECIPES.ceo.parts), 0.72, 0, 0.5, 0, 1.7]],
    hotline: () => [[guest(CHICK, 'shock', { phone: 2 }), -0.42, 0, 0.1, 0.3, 0.95], [posed(kinds.cop[0], poseCop, { call: 0 }), 0.62, 0, -0.35, -0.35, 0.9]],
    takeover: () => [[item(K.CASE), 0, 0, 0, 0.45, 1]],
    facial: () => [[view.rides.portrait('facial', BOAR), 0, 0, 0, 0.4, 1]],
    crispy: () => [[item(PLATE + RECIPES.crispy.parts), 0, 0, 0, 0.3, 1]],
    parade: () => { const { car, wheels, at: x, gangs } = clownCar(), turn = -0.35, s = 1.05; return [[car, 0, 0, 0, turn, s], ...wheels.map((g, i) => [g, x[i] * Math.cos(turn) * s, 0.175 * s, -x[i] * Math.sin(turn) * s, turn, s]), ...gangs.map((g) => [g, 0, 0, 0, turn, s])]; },
    nosy: () => [[guest(DEER, 'look'), 0.35, 0, 0, 0.3, 1], [view.gooGeo, -0.75, 0, 0.6, 0.6, 0.7, 0, '#b54cff']],
    warn: () => [[guest(BOAR, 'panic', { go: 1 }), -0.5, 0, 0, 0.7, 0.95], [guest(OCTO, 'shock'), 0.6, 0, 0.1, -0.4, 0.95]],
    streak: () => [[salad, -0.95, 0, 0, 0.3, 1], [salad, 0, 0.32, 0, 0.3, 1.25], [salad, 1.1, 0.72, 0, 0.3, 1.5], [view.heartGeo, -0.95, 0.85, 0, 0, 0.9, 0, '#ff9d00'], [view.heartGeo, 0, 1.35, 0, 0, 1.2, 0, '#ff7a1c'], [view.heartGeo, 1.1, 1.95, 0, 0, 1.5, 0, '#ff4a3d']],
    blackout: () => [[guest(DEER, 'shock'), 0.45, 0, 0.3, 0.2, 0.95], [chef({ charge: 1 }), -0.5, 0, -0.35, 0.8, 1]],
    happy: () => [[d.model('prop_soda_machine'), -0.5, 0, -0.3, 0.3, 1], [guest(BOAR, 'happy'), 0.6, 0, 0.1, -0.2, 0.9], [item(K.SODA), -0.1, 0, 0.75, 0.2, 1.9], [item(K.SODA), -0.5, 0, 0.8, -0.2, 1.9]],
    raccoon: () => [[posed(party.kinds.raccoon, poseRaccoon, { held: true, go: 0.3 }), 0, 0, 0, 0.45, 1.3], [item(K.CAP), 0.2, 0.52, 0.42, 0.45, 1.3]],
    inspector: () => [[posed(party.kinds.inspector, poseInspector, { write: true, T: 0.4 }), 0, 0, 0, 0.42, 1], [item(K.TOMATO), 0.75, 0, 0.55, 0.3, 1.6]],
    disco: () => [[thing('disco_ball'), 0, 1.75, 0.3, 0, 0.75], [guest(BOAR, 'dance'), -0.55, 0, 0, 0.3, 0.9], [posed(kinds.cop[0], poseCop, { dance: true, T: 0.6 }), 0.55, 0, 0, -0.3, 0.9]],
    tide: () => [[part(water, '#2fb3d6', 0.25), 0, 0, 0, 0, 1], [out(BOAR), 0.75, 0.3, 0.05, 0.3 + Math.PI / 2, 0.85, -Math.PI / 2], [item(K.CAP), -0.55, 0.06, 0.55, 0.5, 1.5], [item(K.ANTLER), 0.35, 0.06, 0.75, 0.9, 1.3]],
    cupid: () => [[posed(party.kinds.cupid, poseCupid, { aim: 1 }), -0.35, 0.75, 0, 0.7, 1.25], [view.heartGeo, 0.75, 0.75, 0.2, 0, 1.7, 0, '#ff5fa2']],
    critic: () => [[critic(), 0, 0, 0, 0.3, 1]],
    zero: () => [[chef({ happy: true, T: 0.25 }), -0.5, 0.45, 0, 0.4, 0.85, 0.12], [out(DEER), 0.95, 0.95, -0.1, 0.5 + Math.PI / 2, 0.85, -Math.PI / 2 + 0.2], [item(PLATE + RECIPES.boar.parts), 0.5, 0.15, 0.5, 0, 1.2, 0.45]],
    howler: () => [[howler(), 0, 0, 0, 0.35, 1]],
    duck: () => [[thing('duck'), 0, 0, 0, 0.5, 1]],
    job: () => [[chef({ held: true }), -0.2, 0, 0, 0.4, 1], [salad, 0.12, 0.66, 0.66, 0.3, 1.7]],
    knife: () => [[chef({ charge: 1 }), 0, 0, 0, 0.6, 1]],
    stall: () => [[d.model('prop_restroom_stall'), 0, 0, 0, 0.35, 1]],
    kinds: () => [[guest(DEER, 'happy'), -0.5, 0, 0, 0.35, 0.95], [item(PLATE + RECIPES.boar.parts), 0.55, 0, 0.5, 0, 1.8], [view.heartGeo, 0.5, 1.35, 0.3, 0, 1.3, 0, '#ff5fa2']],
    deer: () => [[guest(DEER), -0.35, 0, 0, 0.35, 1], [item(K.RAW_DEER), 0.65, 0, 0.4, -0.3, 2]],
    soda: () => [[d.model('prop_soda_machine'), -0.25, 0, -0.2, 0.3, 1], [item(K.SODA), 0.5, 0, 0.5, 0.2, 2.4]],
    rainbow: () => [[item(PLATE + RECIPES.rainbow.parts), 0, 0, 0, 0.3, 1]],
    alley: () => [[d.model('prop_dumpster'), 0.2, 0, -0.3, -0.3, 1], [guest(BOAR, 'smoke'), -0.75, 0, 0.35, 0.5, 0.8]],
    throw: () => [[chef({ held: true, act: { k: 'toss', t: 0.12 } }), -0.75, 0, 0, 0.9, 0.9], [item(K.TOMATO), 0.1, 1.15, 0.3, 0, 1.9, 0.6], [guest(DEER, 'panic', { go: 1 }), 0.95, 0, -0.1, 0.9, 0.9]],
    radio: () => [[d.model('prop_radio'), 0.5, 0, 0.3, -0.3, 1.25], [guest(BOAR, 'happy'), -0.5, 0, 0, 0.4, 0.85]],
    police: () => [[posed(kinds.cop[0], poseCop, { call: 1, T: 1.2 }), 0, 0, 0, 0.35, 1]],
    chute: () => [[d.chuteBox(), 0, 0, 0, 0.35, 1]],
    octo: () => [[guest(OCTO), -0.35, 0, 0, 0.35, 1], [item(PLATE + RECIPES.octo.parts), 0.62, 0, 0.5, 0, 1.7]],
    pair: () => [[guest(BOAR), -0.48, 0, 0, 0.5, 0.95], [guest(OCTO), 0.48, 0, 0, -0.5, 0.95], heart],
    sign: () => [[d.model('prop_wet_sign'), 0, 0, 0, 0.4, 1]],
    spitter: () => [[guest(BOAR, 'walk', { mad: true }), -0.25, 0, -0.1, 0.45, 0.95], mad(0.4), spit(0.62, 0.65, 0.55)],
    shover: () => [[guest(DEER), -0.4, 0, 0, 0.9, 0.95], mad(0.1), [chef({ down: 1 }), 0.75, 0.25, 0.25, -0.5, 0.75, -0.9]],
    belt: () => [[part(new THREE.BoxGeometry(2.4, 0.12, 0.95), '#4a4668', 0.6), 0, 0, 0, 0.25, 1], [part(new THREE.BoxGeometry(2.4, 0.16, 0.08).translate(0, 0, 0.5), '#31d3c6', 0.4), 0, 0, 0, 0.25, 1], [out(OCTO), 0.75, 0.42, -0.2, 0.25 + Math.PI / 2, 0.9, -Math.PI / 2]],
    special: () => [[posed(kinds.cop[1], poseCop, { call: 0 }), -0.35, 0, 0, 0.35, 1], [item(PLATE + RECIPES.special.parts), 0.68, 0, 0.5, 0, 1.8]],
    boar: () => [[guest(BOAR, 'happy'), 0, 0, 0, 0.35, 1]],
    robot: () => { const p = new Puppet(kinds.chef[4]); poseChef(p, { T: 0.3, phase: 0, go: 0, charge: 0.7, down: 0 }); poseBot(p, { T: 0.3 }); p.settle(1); return [[p, 0, 0, 0, 0.42, 1]]; },
    cart: () => [[d.model('serving_cart'), 0.12, 0, 0.1, 0.6, 1], [chef({ push: true }), -0.36, 0, -0.62, 0.6, 1]],
    finale: () => [[chef({ happy: true, T: 0.2 }), -0.45, 0, 0, 0.35, 1], [chef({ happy: true, T: 0.4 }, 1), 0.45, 0, 0, -0.35, 1]],
    crash: () => [[chef({ go: 1, held: true }, 0), -0.52, 0, 0, 0.9, 1], [chef({ go: 1, held: true }, 1), 0.52, 0, 0, -0.9, 1], [view.angerGeo, 0, 1.75, 0.3, 0, 1.6, 0, '#ffb01f']],
    ...Object.fromEntries(kinds.chef.map((_, i) => [`chef${i}`, () => [[chef({ T: 0.6 + i }, i), 0, 0, 0, 0.3, 1]]])),
  };
}
/** Pictures of dishes ('dish:boar') and of what goes on a plate ('part:16'). Meat is shown raw, that tells the animal best. */
const PART_ITEM = { [P.LETTUCE]: K.LETTUCE, [P.TOMATO]: K.TOMATO, [P.CARROT]: K.CARROT, [P.BUN]: K.BUN, [P.BOAR]: K.RAW_BOAR, [P.DEER]: K.RAW_DEER, [P.OCTO]: K.RAW_OCTO, [P.COP]: K.RAW_COP, [P.LINK_BOAR]: K.LINK_BOAR, [P.LINK_DEER]: K.LINK_DEER, [P.INK]: K.INK_OCTO, [P.THIGH]: K.THIGH, [P.FACE]: K.FACE, [P.BRAIN]: K.BRAIN, [P.CHICK]: K.RAW_CHICK };

/** Renders the real models into small pictures, each one once. */
export class Pictures {
  constructor(view) { this.view = view; this.done = new Map(); }

  /** An <img> tag for places that are filled with markup. */
  img(key, title = '') { return `<img src="${this.get(key)}" alt="${title}"${title ? ` title="${title}"` : ''} draggable="false">`; }
  list(key) {
    const [what, id] = key.split(':'), { larder } = this.view;
    if (what === 'dish') return [[larder.item(PLATE + RECIPES[id].parts), 0, 0, 0, 0.35, 1]];
    if (what === 'ware' && id !== 'robot') return [[larder.ware(id), 0, 0, 0, 0.45, 1]];
    if (what === 'part') return [[larder.item(PART_ITEM[id]), 0, 0, 0, id >= P.BOAR ? 0.25 : 0.5, 1]];
    this.scenes ??= scenes(this.view);
    return (this.scenes[id || key] || this.scenes.job)();
  }

  /** A picture as a data URL. `other`: another size than usual, not kept. */
  get(key, other = 0) {
    if (!other && this.done.has(key)) return this.done.get(key);
    const { view } = this, { renderer } = view, s = new THREE.Scene(), bounds = new THREE.Box3(), mat = uber({ rim: '#ffe2b0', rimPower: 0.6 });
    const extra = [], food = /^(dish|part):/.test(key), size = other || (food ? 128 : SIZE), night = key === 'blackout';
    s.environment = view.env;
    s.environmentIntensity = night ? 0.12 : 0.5;
    s.add(night ? new THREE.HemisphereLight('#6d82e8', '#2b2350', 0.9) : new THREE.HemisphereLight('#f2f4ff', '#d9a98a', 1.7));
    const sun = new THREE.DirectionalLight(night ? '#8fa8ff' : '#fff0d4', night ? 1.1 : 2.4);
    sun.position.set(3, 6, 5);
    s.add(sun);
    for (const [g, x, y, z, turn, scale, tilt = 0, glow] of this.list(key)) {
      const m = g instanceof Puppet || g.isGroup ? new THREE.Group() : new THREE.Mesh(g, glow ? new THREE.MeshBasicMaterial({ color: glow }) : mat);
      if (glow) extra.push(m.material);
      if (g instanceof Puppet) { m.add(g.mesh); extra.push(g); } else if (g.isGroup) m.add(g);
      m.position.set(x, y, z);
      m.rotation.set(tilt, turn, 0, 'YXZ');
      m.scale.setScalar(scale);
      s.add(m);
      m.updateMatrixWorld(true);
      if (g instanceof Puppet) { // measure the pose, not the rest position
        const v = new THREE.Vector3(), { count } = g.mesh.geometry.attributes.position;
        g.skeleton.update();
        for (let i = 0; i < count; i += 7) bounds.expandByPoint(g.mesh.getVertexPosition(i, v).applyMatrix4(g.mesh.matrixWorld));
        g.mesh.traverse((o) => { if (o.isMesh && o !== g.mesh) bounds.expandByObject(o, true); }); // hats and fur
      } else bounds.expandByObject(m, true);
    }
    const c = bounds.getCenter(new THREE.Vector3()), box = bounds.getSize(new THREE.Vector3()), cam = new THREE.PerspectiveCamera(24, 1, 0.1, 40);
    const far = (food ? Math.max(box.y * 0.79 + box.z * 0.62, box.x) * 0.49 : Math.max(box.y * 1.06, box.x) * 0.55) / Math.tan((12 * Math.PI) / 180) + box.z / 2;
    cam.position.set(c.x, c.y + far * (food ? 0.62 : 0.24), c.z + far * (food ? 0.78 : 0.97));
    cam.lookAt(c);

    // Rendered in linear light by the game's own renderer, then converted here.
    const rt = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, samples: 4 }), px = new Uint16Array(size * size * 4), old = renderer.getClearColor(new THREE.Color()).clone(), alpha = renderer.getClearAlpha();
    renderer.setRenderTarget(rt);
    renderer.setClearColor(0, 0);
    renderer.clear();
    renderer.render(s, cam);
    renderer.readRenderTargetPixels(rt, 0, 0, size, size, px);
    renderer.setRenderTarget(null);
    renderer.setClearColor(old, alpha);
    rt.dispose();
    mat.dispose();
    for (const m of extra) m.dispose();
    const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d'), img = ctx.createImageData(canvas.width = size, canvas.height = size);
    const half = THREE.DataUtils.fromHalfFloat;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const i = ((size - 1 - y) * size + x) * 4, o = (y * size + x) * 4, a = Math.min(1, half(px[i + 3]));
      if (a < 0.004) continue;
      for (let k = 0; k < 3; k++) { const v = Math.min(1, half(px[i + k]) / a); img.data[o + k] = 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055); }
      img.data[o + 3] = 255 * a;
    }
    ctx.putImageData(img, 0, 0);
    const url = canvas.toDataURL();
    if (!other) this.done.set(key, url);
    return url;
  }
}
