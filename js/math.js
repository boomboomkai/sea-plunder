export const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
