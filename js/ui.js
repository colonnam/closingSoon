import {createIcons,Search,Clock3,Heart,Moon,ArrowRight,MapPin,CalendarDays,ChevronDown,Sun,Route,RefreshCw,LocateFixed,Pencil,Footprints,Bike,CarFront,Maximize2,Navigation,X,Store} from 'lucide'
export const $=id=>document.getElementById(id)
const icons={Search,Clock3,Heart,Moon,ArrowRight,MapPin,CalendarDays,ChevronDown,Sun,Route,RefreshCw,LocateFixed,Pencil,Footprints,Bike,CarFront,Maximize2,Navigation,X,Store}
export function decorate(root=document){
  createIcons({icons,root,nameAttr:'data-icon',attrs:{'aria-hidden':'true'}})
}
decorate()
decorate($('pin').content)
const dialog=document.querySelector('dialog')
export function modal(title,html=''){
  $('heading').textContent=title
  $('body').innerHTML=html
  decorate($('body'))
  if(!dialog.open) dialog.showModal()
  dialog.scrollTop=0
  return $('body')
}
export const close=()=>dialog.close()
export function active(box){
  return dialog.open && $('body').firstElementChild===box
}
$('close').onclick=close
dialog.onclick=e=>{if(e.target===dialog) close()}
export function choice(parent,title,sub,action){
  const button=document.createElement('button')
  button.className='choice'
  const name=document.createElement('strong')
  name.textContent=title
  const label=document.createElement('small')
  label.textContent=sub
  button.append(name,label)
  button.onclick=action
  parent.append(button)
}
export function load(key,fallback){
  try{return JSON.parse(localStorage.getItem('cs-'+key))??fallback}catch{return fallback}
}
export function save(key,value){
  try{localStorage.setItem('cs-'+key,JSON.stringify(value))}
  catch{alert('Stockage local indisponible.')}
}
document.documentElement.classList.toggle('dark',load('dark',false))
$('theme').onclick=()=>save('dark',document.documentElement.classList.toggle('dark'))
