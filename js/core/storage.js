import {load,save} from '../ui.js'
export const defaults={mode:0,visit:15,min:5,priority:5,safety:5,radius:2,returnHome:false,theme:load('dark',null)==null?'system':load('dark',false)?'dark':'light',format:'24',home:null,alerts:false}
export const prefs={...defaults,...load('prefs',{})}
export const favorites=load('favorites',[])
export const recent=load('history',[])
export const plans=load('plans',[])
export const key=p=>[p.lat,p.lon,p.name].join('|')
export const coordinates=p=>!!p && Number.isFinite(p.lat)&&Number.isFinite(p.lon)&&Math.abs(p.lat)<=90&&Math.abs(p.lon)<=180
export const match=(a,b)=>key(a)===key(b)

export function remember(p){
  for(const collection of [favorites,recent]){
    const i=collection.findIndex(item=>match(item,p))
    if(i>=0)collection[i]=p
  }
  save('favorites',favorites)
  save('history',recent)
}

export function fresh(){
  return {name:'Mes courses',origin:prefs.home,stops:[],mode:prefs.mode,safety:prefs.safety,returnHome:prefs.returnHome,start:null,until:null,manualOrder:false}
}

export function step(p){
  return {...p,id:crypto.randomUUID(),priority:p.priority??prefs.priority,duration:p.duration??prefs.visit,min:p.min??prefs.min,max:p.max??null,auto:p.auto??false}
}

export function validatePlan(p){
  if(!p||typeof p.name!=='string'||!Array.isArray(p.stops)||p.stops.length>50)throw Error('Parcours invalide ou plus de 50 magasins.')
  const number=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max
  if(!number(p.mode,0,2)||!number(p.safety,0,120))throw Error('Vérifie le transport et la marge.')
  for(const point of [p.origin,p.endPoint,...p.stops].filter(Boolean)){
    if(!coordinates(point)||typeof point.name!=='string')throw Error('Adresse manquante ou invalide.')
  }
  for(const s of p.stops){
    if(!number(s.priority,1,10)||!number(s.duration,1,1440)||!number(s.min,1,1440)||
      (s.max!=null&&!number(s.max,s.min,1440)))throw Error('Vérifie les durées et priorités de '+s.name+'.')
  }
  if(new Set(p.stops.map(key)).size!==p.stops.length)throw Error('Un commerce figure deux fois dans le parcours.')
  for(const date of [p.start,p.until,p.departure])if(date!=null && !number(date,0,8640000000000000))throw Error('Date invalide.')
  return p
}

export function applyTheme(){
  const dark=prefs.theme==='dark'||(prefs.theme==='system'&&matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.classList.toggle('dark',dark)
  document.querySelector('meta[name=theme-color]').content=dark?'#141222':'#6941ed'
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change',applyTheme)
applyTheme()
