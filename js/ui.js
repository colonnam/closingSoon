import {createIcons,House,Settings,Plus,ChevronLeft,Share2,ArrowUpRight,ShoppingBag,Bookmark,History,Trash2,ArrowUp,ArrowDown,Search,Clock3,Heart,Moon,ArrowRight,MapPin,CalendarDays,ChevronDown,Sun,Route,RefreshCw,LocateFixed,Pencil,Footprints,Bike,CarFront,Maximize2,Navigation,X,Store} from 'lucide'
export const $=id=>document.getElementById(id)
const icons={House,Settings,Plus,ChevronLeft,Share2,ArrowUpRight,ShoppingBag,Bookmark,History,Trash2,ArrowUp,ArrowDown,Search,Clock3,Heart,Moon,ArrowRight,MapPin,CalendarDays,ChevronDown,Sun,Route,RefreshCw,LocateFixed,Pencil,Footprints,Bike,CarFront,Maximize2,Navigation,X,Store}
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

export function escape(value){
  return String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char])
}
let timer
export function toast(message){
  $('toast').textContent=message
  $('toast').hidden=false
  clearTimeout(timer)
  timer=setTimeout(()=>$('toast').hidden=true,4100)
}
export async function share(title,content){
  const url=new URL(location.href)
  url.hash='share='+encodeURIComponent(JSON.stringify(content))
  try{
    if(navigator.share)await navigator.share({title,url:url.href})
    else{
      await navigator.clipboard.writeText(url.href)
      toast('Lien copié')
    }
  }catch(e){if(e.name!=='AbortError')prompt('Copie ce lien',url.href)}
}
