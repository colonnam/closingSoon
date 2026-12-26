import {$,escape as esc,modal,close,choice} from '../ui.js'
import {favorites,prefs,coordinates,match} from '../core/storage.js'
import {lookup,editHours,explore} from '../views/places.js'
import {locate} from '../geolocation.js'
import {schedule,status,clock} from '../schedule.js'

export const transports=['À pied','Vélo','Voiture']
export const priorities=Array.from({length:10},(_,i)=>i===9?'10 · Obligatoire':String(i+1))
export function select(name,label,options,selected,offset=0){
  return `<label>${label}<select name="${name}">${options.map((text,i)=>'<option value="'+(i+offset)+'" '+(selected===i+offset?'selected':'')+'>'+esc(text)+'</option>').join('')}</select></label>`
}
export function numeric(name,label,value,min=1,max=1440){
  return `<label>${label}<input type="number" inputmode="numeric" name="${name}" value="${esc(value)}" min="${min}" max="${max}" ${value==null?'':'required'}></label>`
}
export function check(name,label,on){
  return `<label class="check"><input name="${name}" type="checkbox" ${on?'checked':''}>${label}</label>`
}
export function editStep(p,apply){
  modal(p.name,`<form id="stepForm">
    ${select('priority','Priorité',priorities,p.priority,1)}
    ${check('auto','Calculer le temps disponible',p.auto)}
    <div id="fixed">${numeric('duration','Durée en minutes',p.duration)}</div>
    <div id="flex" class="pair">${numeric('min','Minimum (min)',p.min)}${numeric('max','Maximum facultatif',p.max)}</div>
    <small>En automatique, le parcours réserve le minimum puis distribue le temps libre selon les priorités.</small>
    <button class="primary">Enregistrer</button></form>`)
  const form=$('stepForm'),items=form.elements
  items.auto.onchange=()=>{
    $('fixed').hidden=items.auto.checked
    $('flex').hidden=!items.auto.checked
    items.duration.disabled=items.auto.checked
    items.min.disabled=items.max.disabled=!items.auto.checked
  }
  items.auto.onchange()
  form.onsubmit=e=>{
    e.preventDefault()
    const max=+items.max.value||null
    if(items.auto.checked && max && max<+items.min.value){
      items.max.setCustomValidity('Maximum inférieur au minimum')
      items.max.reportValidity()
      items.max.oninput=items.min.oninput=()=>items.max.setCustomValidity('')
      return
    }
    const updated={...p,auto:items.auto.checked,priority:+items.priority.value}
    if(updated.auto)Object.assign(updated,{min:+items.min.value,max})
    else updated.duration=+items.duration.value
    close()
    apply(updated)
  }
}

export function endpoint(title,callback,gps=false){
  const box=modal(title,'<p>Les points du parcours sont envoyés à OSRM. Le départ est enregistré sur cet appareil avec le brouillon. Une position GPS est retirée des liens partagés.</p>')
  choice(box,'Saisir une adresse','Rue et ville',()=>lookup(title,callback,true))
  if(gps)choice(box,'Ma position','Autoriser pour ce départ',async()=>{
    button.disabled=true
    message.textContent='Localisation en cours… Autorise l’accès si le navigateur te le demande.'
    try{
      const data=await locate()
      if(button.isConnected&&document.querySelector('dialog').open){
        close()
        callback({...data,name:'Ma position'})
      }
    }catch(e){
      if(button.isConnected){message.textContent=e.message;button.disabled=false}
    }
  })
  const button=box.lastElementChild
  const message=document.createElement('p')
  message.setAttribute('role','status')
  if(gps)box.append(message)
  if(prefs.home)choice(box,'Adresse favorite',prefs.home.name,()=>{close();callback(prefs.home)})
  for(const p of favorites.filter(coordinates))choice(box,p.name,p.label,()=>{close();callback(p)})
}

export function pickFavorites(add,draft){
  const box=modal('Mes favoris','<div id="favoritePicker"></div><button class="primary" id="addFavorites" disabled>Ajouter au parcours</button>')
  const list=$('favoritePicker'),submit=$('addFavorites')
  if(!favorites.length){
    box.textContent='Touche le cœur sur une fiche magasin pour la retrouver ici.'
    choice(box,'Rechercher un magasin','Nom ou adresse',()=>lookup('Ajouter un magasin',p=>add([p]),false,draft.origin))
    return
  }
  const chosen=new Set()
  for(const p of favorites){
    const reason=draft.stops.some(s=>match(s,p))?'Déjà dans le parcours':p.demo||!coordinates(p)?'Adresse à préciser':''
    const label=document.createElement('label')
    label.className='choice check'
    label.innerHTML='<input type="checkbox"><span><strong>'+esc(p.name)+'</strong><small>'+esc([reason,p.label].filter(Boolean).join(' · '))+'</small></span>'
    const input=label.firstElementChild
    input.disabled=!!reason
    input.onchange=()=>{
      if(input.checked)chosen.add(p)
      else chosen.delete(p)
      submit.disabled=!chosen.size
      submit.textContent='Ajouter au parcours ('+chosen.size+')'
    }
    list.append(label)
  }
  submit.onclick=()=>{close();add([...chosen])}
}

export function addMenu(add,draft){
  const box=modal('Ajouter une étape')
  choice(box,'Rechercher un magasin','Nom, adresse ou point sur la carte',()=>lookup('Ajouter un magasin',p=>add([p]),false,draft.origin))
  choice(box,'Mes favoris','Sélectionner un ou plusieurs magasins',()=>pickFavorites(add,draft))
  choice(box,'Autour de moi','Liste ou carte',()=>explore(p=>add([p])))
}

export function hoursText(shop,date){
  try{
    if(!shop.hours)throw Error()
    const plan=schedule(shop,date)
    const s=status(plan,date)
    const text=s.remaining?'Ferme à '+clock(s.end,shop.zone):plan.week[0].hours
    return esc(text)
  }catch{return 'Compléter les horaires'}
}

export function editStopHours(p,apply){
  editHours(p,updated=>apply({...updated,id:p.id}))
}

export function inputDate(value){
  if(!value)return ''
  const d=new Date(value)
  return new Date(value-d.getTimezoneOffset()*60000).toISOString().slice(0,16)
}
