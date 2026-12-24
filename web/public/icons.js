import { K } from '../shared/sim.js';

const STEAK = `<svg viewBox="0 0 32 32" aria-hidden="true">
<ellipse cx="16" cy="19" rx="14" ry="9.5" fill="#fff"/><ellipse cx="16" cy="19" rx="14" ry="9.5" fill="none" stroke="#c9c2b2"/>
<path d="M7 18c0-5 5-8 10-8 5.500 0 9 3 8.500 7-.5 4.500-5 6.500-9.500 6.500S7 22.500 7 18z" fill="#7a2f1a"/>
<path d="M9.500 17.500c.5-3 4-5 7.500-5 4 0 6.300 2 6 4.500" fill="none" stroke="#f0b795" stroke-width="1.800" stroke-linecap="round"/>
<path d="M12 21l3-6M16 21.500l3-6M20 21l2-4" stroke="#40140a" stroke-width="1.500" stroke-linecap="round"/></svg>`;
const BURGER = `<svg viewBox="0 0 32 32" aria-hidden="true">
<path d="M5 14c0-6 5-9 11-9s11 3 11 9z" fill="#d98f38"/><path d="M11 9.500h.01M16 8h.01M21 9.500h.01M13.500 12h.01M18.500 12h.01" stroke="#fff3d0" stroke-width="1.800" stroke-linecap="round"/>
<path d="M4 16c2-2 4 1 6 0s4-1 6 0 4 1 6 0 4-2 6 0v1.500H4z" fill="#5fae3f"/><path d="M5 17.500h22l-5 3.500-3-2z" fill="#ffc233"/>
<rect x="5" y="18.500" width="22" height="4" rx="2" fill="#5a2412"/><path d="M5 24h22c0 3-2 4-4 4H9c-2 0-4-1-4-4z" fill="#d98f38"/></svg>`;

const TAKOYAKI = `<svg viewBox="0 0 32 32" aria-hidden="true">
<g fill="#e39a45"><circle cx="9.500" cy="15" r="6"/><circle cx="22.500" cy="15" r="6"/><circle cx="16" cy="11.500" r="6.500"/></g>
<path d="M4.500 13c1-3 3-4 5.500-4 .5-2.500 3-4.500 6-4.500s5.500 2 6 4.500c2.500 0 4.500 1 5.500 4-1.500 1.500-3 .5-4 1.500s-2.500-.5-3.500 0-2.500 1.500-4 .5-3 1-4-.5-2.500.5-3.500 0-2.500 0-4-1.500z" fill="#6b2a14"/>
<path d="M12 8.500l2 1M18 7l1.500 1.500M8 12l1.500.500M23 11.500l1.500 1M15.500 11.500l1.500-.500" stroke="#8fd866" stroke-width="1.500" stroke-linecap="round"/>
<path d="M2 18h28l-4 9H6z" fill="#fff1d2" stroke="#d8b27a" stroke-linejoin="round"/><path d="M6.500 21.500h19" stroke="#f0483e" stroke-width="1.800" stroke-linecap="round"/></svg>`;

const ICONS = { [K.BOAR_STEAK]: STEAK, [K.DEER_BURGER]: BURGER, [K.TAKOYAKI]: TAKOYAKI };
export const dishIcon = (dish) => ICONS[dish];
