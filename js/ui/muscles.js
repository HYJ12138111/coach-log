// Bilateral region guide. This schematic shows location, not side or intensity.
const front={
 d:'M9 28Q20 27 21 42L14 39Z',x:'M.5 30L10 29L14 40Q9 47 .5 43Z',
 j:'M15 41L21 44L22 58Q14 54 15 41',b:'M.5 45L7 46L5 72L.5 77Z',
 z:'M9 45L14 42L13 51L8 54Z',o:'M8 55L13 52L14 69L6 72Z',
 f:'M6 73L15 70L11 84Z',a:'M1 80L5 75L9 84L3 105Z',
 q:'M10 85L16 75Q19 92 13 111L6 109L5 104Z',
 t:'M13 117Q18 125 11 149L9 147L9 118Z'
}
const back={
 u:'M1 21L5 22L14 30L1 36Z',r:'M1 37L12 31L10 43L1 49Z',
 d:'M14 29Q21 29 21 42L14 39Z',i:'M15 41L21 44L22 58Q15 55 15 41',
 l:'M4 49L14 40L12 60L4 64Z',e:'M1 50L3 50L4 67L1 71Z',
 m:'M6 70L13 65L16 76L13 78Z',g:'M1 73L5 69L15 79Q17 90 1 86Z',
 h:'M3 88Q11 90 16 85L13 110L6 112Z',
 c:'M5 119Q8 123 13 117Q18 137 8 137Q3 133 5 119',
 s:'M4 128Q8 146 15 128L11 145L8 146Z'
}
const shared={
 w:'M18 58L24 59L28 77L24 78Z',p:'M8 151L12 151L17 158Q14 161 7 158Z'
}
export function muscleGuide({main,assist,primary,secondary}){
 const region=([id,d])=>`<path d="${d}" fill="${main.includes(id)?'#cf5423':assist.includes(id)?'#087e8a':'#c6d6de'}"/>`
 function figure(x,parts,label){
   const half=`<path fill="#dfebef" d="M0 19L5 19L6 25L16 29Q22 31 22 43L24 56L29 76L32 82L32 89L28 91L23 81L17 61L14 53L13 64Q21 83 14 112Q19 126 12 150L18 158Q18 162 6 160L6 150L3 131L4 114L0 84Z"/>${Object.entries({...parts,...shared}).map(region).join('')}`
   return `<g transform="translate(${x} 3)" stroke="#f5f9fa" stroke-width=".65"><ellipse cy="12" rx="8.5" ry="11" fill="#c6d6de"/>${half}<g transform="scale(-1 1)">${half}</g><text y="176" fill="#466375" text-anchor="middle" stroke="none" font-size="12">${label}</text></g>`
 }
 return `<div class="st-muscles">
    <svg aria-hidden="true" viewBox="0 0 140 185">${figure(35,front,'正面')}${figure(105,back,'背面')}</svg>
    <div><strong>主要发力</strong><div>${primary}</div><strong>辅助与稳定</strong><div>${secondary}</div>
    <small>图示标出肌群区域，左右侧按动作说明练习。颜色不代表用力大小。</small></div>
 </div>`
}
