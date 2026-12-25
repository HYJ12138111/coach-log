const paths={
 record:'M9 3h6v4H9z M8 5H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1h-3 M8 12h8 M8 16h6',
 library:'M3 4h7v7H3z M14 4h7v7h-7z M3 15h7v6H3z M14 15h7v6h-7z',
 compare:'M3 18l6-6 4 3 8-10m-6 0h6v6 M3 5v4 M7 5v2',
 overview:'M4 21V11h3v10z M11 21V4h3v17z M18 21V8h3v13z',
 settings:'M3 6h4m4 0h10M3 12h10m4 0h4M3 18h4m4 0h10 M7 6a2 2 0 1 1 4 0 2 2 0 1 1-4 0 M13 12a2 2 0 1 1 4 0 2 2 0 1 1-4 0 M7 18a2 2 0 1 1 4 0 2 2 0 1 1-4 0',
 arrow:'M4 12h16m-7-7 7 7-7 7',chevron:'M9 5l7 7-7 7',
 plus:'M5 12h14 M12 5v14',close:'M6 6l12 12M6 18 18 6',
 play:'M6 4l13 8-13 8Z',pause:'M8 5v14 M16 5v14',
 reset:'M4 4v6h6 M4 10a8.5 8.5 0 1 1 1.5 7',
 audio:'M3 9h4l5-4v14l-5-4H3z M16 8q4 4 0 8 M19 5q7 7 0 14',
 mute:'M3 9h4l5-4v14l-5-4H3z M16 9l6 6m0-6-6 6',
 person:'M8 7a4 4 0 1 1 8 0 4 4 0 1 1-8 0M4 21v-2a8 5 0 0 1 16 0v2Z',
 timer:'M4 14a8 8 0 1 1 16 0 8 8 0 1 1-16 0 M10 2h4 M12 2v4 M18 8l2-2 M12 14l3-4',
 weight:'M2 10v4m3-8v12m3-10v8m0-4h8m0-4v8m3-10v12m3-8v4',
 download:'M12 3v12m-5-5 5 5 5-5 M4 16v5h16v-5',
 upload:'M12 15V3m-5 5 5-5 5 5 M4 16v5h16v-5',
 shield:'M12 2l8 3v6q0 7-8 11-8-4-8-11V5Z M8 12l3 3 5-6',
 expand:'M4 10V4h6 M14 4h6v6 M20 14v6h-6 M10 20H4v-6',
 note:'M4 20h4L21 7l-4-4L4 16z M13 7l4 4',
 check:'M4 12l5 5 11-11',
 calendar:'M4 5h16v16H4z M4 10h16 M8 3v4 M16 3v4',
 heart:'M12 21 3 12A5.6 5.6 0 0 1 12 5a5.6 5.6 0 0 1 9 7z',
 search:'M4 11a7 7 0 1 1 14 0 7 7 0 1 1-14 0 M16.5 16.5 21 21',
 more:'M5 12h.01 M12 12h.01 M19 12h.01',
 back:'M15 5l-7 7 7 7',
 trash:'M4 7h16 M9 7V4h6v3 M6 7l1 14h10l1-14',
 track:'M9 5h6a7 7 0 1 1 0 14H9A7 7 0 1 1 9 5ZM9 9h6a3 3 0 1 1 0 6H9a3 3 0 1 1 0-6Z'
}
export function icon(name){
 return `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`
}
export const title=(label,name,controls='')=>`<header class="page-title"><div><div class="kicker">${label}</div><h1>${name}</h1></div>${controls}</header>`
export const stats=items=>`<div class="stat-tiles">${items.map(([name,value,unit])=>`<div class="tile"><div class="muted">${name}</div><div class="v num">${value} <small>${unit||''}</small></div></div>`).join('')}</div>`
