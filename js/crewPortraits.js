import { CREW } from './config.js';

const line='stroke="#2a160e" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"';
const eyes=(y=33,gap=7)=>[-1,1].map(s=>`<ellipse cx="${32+s*gap}" cy="${y}" rx="1.9" ry="2.5" fill="#2a160e"/><circle cx="${32.7+s*gap}" cy="${y-1}" r=".7" fill="#fff"/>`).join('');
const face=(skin,shade)=>`<path d="M20 28v8q1 13 12 14 11-1 12-14v-8Z" fill="${skin}" ${line}/><path d="M21 38q2 11 11 12 9-1 11-12-3 7-11 7t-11-7Z" fill="${shade}"/><path d="M32 34l-2 5q2 1.4 4 0" fill="none" ${line}/>`;
const art={
  gunner:`<path d="M8 66q1-15 15-17h18q14 2 15 17Z" fill="#8b2f22" ${line}/><path d="M26 49h12l-6 12Z" fill="#f3dfb4" ${line}/>
    <path d="M11 57l40-5 1 5-40 6Z" fill="#5a3a22" ${line}/><circle cx="20" cy="58.5" r="2.4" fill="#33343b"/><circle cx="31" cy="57" r="2.4" fill="#33343b"/><circle cx="42" cy="55.5" r="2.4" fill="#33343b"/>
    ${face('#e9a877','#cf8658')}<path d="M18 33q-1 20 14 25 15-5 14-25-2 7-7 6-4-3-7-1-3-2-7 1-5 1-7-6Z" fill="#c9421f" ${line}/>
    <path d="M27 44q5 3 10 0-1 4-5 4t-5-4Z" fill="#6b1d12"/><path d="M24 42l-2 8M32 50v5M40 42l2 8" fill="none" stroke="#8f2a12" stroke-width="1.5" stroke-linecap="round"/>
    ${eyes(32)}<path d="M20 28l8 2M44 28l-8 2" stroke="#8f2a12" stroke-width="3" ${line}/>
    <path d="M17 27q-1-17 15-18 16 1 15 18-15-6-30 0Z" fill="#d9a63f" ${line}/><path d="M17 27q15-6 30 0l-1-5q-14-5-28 0Z" fill="#2f6e86" ${line}/><path d="M46 24l9-3-3 6 4 4-10-3Z" fill="#2f6e86" ${line}/>`,
  helmsman:`<path d="M9 66q1-14 14-17h18q13 3 14 17Z" fill="#1f6d86" ${line}/><path d="M24 48l8 9 8-9 3 4-11 12-11-12Z" fill="#fff3d2" ${line}/>
    <path d="M16 26q-6 16 0 27 5 2 7-2V28ZM48 26q6 16 0 27-5 2-7-2V28Z" fill="#274a8f" ${line}/>
    ${face('#f4c79c','#dca274')}${eyes(34)}<path d="M22 30q3-2.5 6-1M42 30q-3-2.5-6-1" fill="none" ${line}/><path d="M27.500 43.500q4.500 3.500 9 0" fill="none" ${line}/><path d="M22 40l4-1M42 40l-4-1" stroke="#ea8f73" stroke-width="2.200" stroke-linecap="round"/>
    <path d="M18 32q-1-18 14-19 15 1 14 19-5-3-7-9-8 7-21 9Z" fill="#345fb0" ${line}/>
    <path d="M12 21q4-15 20-15t20 15q-20-9-40 0Z" fill="#7a4526" ${line}/><path d="M14 19q18-8 36 0" fill="none" stroke="#f2c14e" stroke-width="2.400"/><path d="M45 13q9-9 12 0-6-1-9 5Z" fill="#fff6dc" ${line}/>
    <circle cx="17" cy="44" r="2.200" fill="none" stroke="#f2c14e" stroke-width="1.700"/>`,
  surgeon:`<path d="M9 66q1-14 14-17h18q13 3 14 17Z" fill="#f4f1e4" ${line}/><path d="M25 48l7 8 7-8 2 18H23Z" fill="#5a9a8f" ${line}/>
    <path d="M44 55h8M48 51v8" stroke="#2f8f6b" stroke-width="3.400"/>
    ${face('#edbd92','#d29a6c')}${eyes(34,6.500)}<g fill="#bfeaf244" stroke="#8d6420" stroke-width="1.700"><circle cx="25.500" cy="34" r="5"/><circle cx="38.500" cy="34" r="5"/><path d="M30.500 33.500q1.500-1.200 3 0" fill="none"/></g>
    <path d="M21 41q3 11 11 13 8-2 11-13-4 3-7 1-4-2-8 0-3 2-7-1Z" fill="#fff" ${line}/><path d="M28 45q4 2 8 0" fill="none" ${line}/>
    <path d="M20 27l8-1M44 27l-8-1" stroke="#fff" stroke-width="3.200" stroke-linecap="round"/>
    <path d="M15 27q-5-11 5-14 4-7 12-6 9-2 13 6 9 4 4 14-17-5-34 0Z" fill="#fff" ${line}/><path d="M16 27q16-5 32 0l-1-5q-15-4-30 0Z" fill="#dfe7e4" ${line}/><path d="M32 12v7M28.500 15.500h7" stroke="#2f8f6b" stroke-width="2.800"/>`,
  trader:`<path d="M7 66q1-15 16-17h18q15 2 16 17Z" fill="#6a3b83" ${line}/><path d="M22 49q-6 6-5 17h7l2-16ZM42 49q6 6 5 17h-7l-2-16Z" fill="#f2c14e" ${line}/><path d="M27 50h10l-5 9Z" fill="#fff3d2" ${line}/>
    <circle cx="32" cy="61" r="3.400" fill="#4fc3a1" ${line}/>
    <path d="M18 27v9q0 14 14 15 14-1 14-15v-9Z" fill="#dba06c" ${line}/><path d="M19 39q2 11 13 12 11-1 13-12-4 7-13 7t-13-7Z" fill="#bf8150"/>
    ${eyes(33)}<path d="M22 29q3-3 6-1M42 27q-3-3-6 0" fill="none" stroke-width="2.200" ${line}/><path d="M32 34l-2.500 5q2.500 1.600 5 0" fill="none" ${line}/>
    <path d="M32 41q-6-3-9 1-3 3-6 0 2 6 8 5 5-1 7-3 2 2 7 3 6 1 8-5-3 3-6 0-3-4-9-1Z" fill="#2f2230" ${line}/><path d="M29 47q3 2 6 0-3 7-6 0Z" fill="#2f2230"/>
    <path d="M15 27q-4-9 5-12 3-8 12-8 10 0 12 8 9 3 5 12-17-6-34 0Z" fill="#2c8c80" ${line}/><path d="M17 24q14-12 29-9M20 15q14 1 26 11" fill="none" stroke="#1c6158" stroke-width="1.700"/>
    <circle cx="32" cy="21" r="4" fill="#f2c14e" ${line}/><circle cx="32" cy="21" r="1.500" fill="#c8402f"/><path d="M32 17q-2-9 5-13 1 8-3 13Z" fill="#fff6dc" ${line}/>`
};
// Painted busts, with the equipment icons as a fallback.
export const portrait=(id,painted=CREW.portraits)=>painted?
  `<svg viewBox="0 0 64 64" aria-hidden="true">${art[id]}</svg>`:
  `<img src="./assets/icons/icon_${CREW.members[id].icon}.webp" alt="">`;
