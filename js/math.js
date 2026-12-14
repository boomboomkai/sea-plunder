export const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export const angleDifference=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
export const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
export const randomInt=(min,max)=>min+Math.floor(Math.random()*(max-min+1));
export const bearing=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z);
