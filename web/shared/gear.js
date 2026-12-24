// What the shop sells between two shifts. A chef keeps it for good and can put it away again.
export const GEAR = {
  turbo: { name: 'Overclocked Processor', price: 500, text: 'Meat in half the time. It roars, so guests nearby turn their heads to the kitchen.' },
  mop: { name: 'Turbo Mop', price: 900, text: 'One wipe and the goo is gone.' },
  cart: { name: 'Room Service Cart', price: 1600, text: 'Parked in the restroom. Under the cloth nobody sees the body, and you walk at full speed. Do not bump into a table!' },
};
/** The gear in `list` that exists, in shop order. */
export const validGear = (list) => (Array.isArray(list) ? Object.keys(GEAR).filter((id) => list.includes(id)) : []);
