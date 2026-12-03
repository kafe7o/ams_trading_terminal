// Проверка на самия тест: на случайна цена нищо не бива да излезе „РАБОТИ“ (node tests/smc_random_check.js)
const E=require('./smc_edge.js');
function gen(n,seed){let a=seed>>>0;const r=()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296};const g=()=>{let u=0;for(let i=0;i<12;i++)u+=r();return u-6};
 const B=[];let p=10000,t=Date.UTC(2019,8,9);for(let i=0;i<n;i++){const o=p;let h=o,l=o;for(let k=0;k<8;k++){p*=Math.exp(0.004*g());h=Math.max(h,p);l=Math.min(l,p)}B.push({t,o,h,l,c:p,v:1000*(1+r())});t+=4*3600e3}return B}
for (const seed of [7,99,2024,31337,555,8080]) { const t0=Date.now(); const rows=E.run(gen(15800,seed),'RW'+seed); console.log('seed',seed,'ms',Date.now()-t0);
 for(const x of rows) console.log((x.name).padEnd(42),String(x.n).padStart(6),String(x.p).padStart(6),('['+x.ci+']').padEnd(13),String(x.base).padStart(6),String(x.h1).padStart(6),String(x.h2).padStart(6),' ',x.v) }
