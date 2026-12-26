import {$,escape as esc,decorate,modal,close,choice} from '../ui.js'
import {plans} from '../core/storage.js'
import {hoursSource} from '../hours-source.js'
import {transports,select,numeric,check,inputDate,endpoint,addMenu,pickFavorites,editStep,hoursText,editStopHours} from './controls.js'

function stopCard(p,i,draft){
  return `<article class="card panel stop" data-stop="${i}">
    <div class="between"><h2><span class="rank">${i+1}</span>${esc(p.name)}</h2>
    <button data-tool="remove" aria-label="Retirer ${esc(p.name)}"><i data-icon="Trash2"></i></button></div>
    <small>${esc(p.label)}</small>
    <small>${esc(hoursSource(p))}</small>
    <button data-tool="hours" class="link"><i data-icon="CalendarDays"></i>${hoursText(p,draft.start||Date.now())} <i data-icon="Pencil"></i></button>
    <div class="between"><button class="secondary stepButton" data-tool="edit">
      ${p.priority===10?'Obligatoire':'Priorité '+p.priority+'/10'} · ${p.auto?'Auto dès '+p.min+' min':p.duration+' min'} <i data-icon="Pencil"></i>
    </button>
    <div class="tools"><button aria-label="Monter" data-tool="up" ${i?'':'disabled'}><i data-icon="ArrowUp"></i></button>
    <button aria-label="Descendre" data-tool="down" ${i===draft.stops.length-1?'disabled':''}><i data-icon="ArrowDown"></i></button></div></div>
  </article>`
}

export function formView(draft,actions){
  const box=$('planner')
  box.innerHTML=`<div class="between"><h1>Mon parcours</h1><button id="manage"><i data-icon="Bookmark"></i>Mes parcours</button></div>
  ${draft.done?.length?'<p class="notice">'+draft.done.length+' étapes déjà traitées. Le calcul porte sur les visites restantes.</p>':''}
  <div class="tripColumns">
  <form class="card panel" id="tripForm">
    <label>Nom du parcours<input required name="name" maxlength="70" value="${esc(draft.name)}"></label>
    <label>Point de départ<button type="button" class="secondary" id="chooseStart"><i data-icon="MapPin"></i>${esc(draft.origin?.name||'Ma position ou une adresse')}</button></label>
    <div class="pair">
      <label>Départ<input name="start" type="datetime-local" value="${inputDate(draft.start)}"><small>Vide pour maintenant</small></label>
      <label>Fin au plus tard<input name="until" type="datetime-local" value="${inputDate(draft.until)}"><small>Facultatif, retour compris. Sans limite saisie, chaque visite se termine avant la fermeture du commerce.</small></label>
    </div>
    <small>Dates et heures de ton appareil · ${esc(Intl.DateTimeFormat().resolvedOptions().timeZone)}</small>
    <div class="pair">${select('mode','Transport',transports,draft.mode)}${numeric('safety','Marge (min)',draft.safety,0,120)}</div>
    ${check('returnHome','Revenir au départ',draft.returnHome)}
    <div class="pair" id="destinationField" ${draft.returnHome?'hidden':''}><button type="button" class="secondary" id="chooseEnd">${esc(draft.endPoint?.name||'Ajouter une arrivée')}</button>
    ${draft.endPoint?'<button id="noEnd" type="button">Retirer</button>':''}</div>
    <small>Les itinéraires OSRM utilisent tous les points de ce parcours.</small>
  </form>
  <div class="stops">
    <h2>Magasins · ${draft.stops.length}</h2>
    <div class="pair"><button class="secondary" id="pickFavorites"><i data-icon="Heart"></i>Favoris</button><button class="secondary" id="addStop"><i data-icon="Plus"></i>Ajouter</button></div>
    ${draft.stops.length?check('manualOrder','Respecter cet ordre',draft.manualOrder):'<button class="emptyStep" id="firstStop"><i data-icon="ShoppingBag"></i>Ajouter mon premier magasin</button>'}
    ${draft.stops.map((p,i)=>stopCard(p,i,draft)).join('')}
    <small>10/10 rend la visite obligatoire. Chaque priorité passe avant toutes celles de niveau inférieur.</small>
  </div></div>
  <div id="planStatus" role="status"></div>
  <div class="tripActions"><button id="savePlan" class="secondary">Enregistrer</button><button class="primary" id="optimize">Calculer le parcours<i data-icon="ArrowRight"></i></button></div>
  <div class="pair"><button class="link" id="startOver">Nouveau</button><button id="sharePlan" class="link">Partager</button></div>`
  decorate(box)
  const form=$('tripForm')
  const sync=()=>{
    const fields=form.elements
    for(const key of ['start','until'])draft[key]=fields[key].value?+new Date(fields[key].value):null
    draft.name=fields.namedItem('name').value
    draft.mode=+fields.mode.value
    draft.safety=+fields.safety.value
    draft.returnHome=fields.returnHome.checked
    $('destinationField').hidden=draft.returnHome
    draft.manualOrder=!!box.querySelector('[name=manualOrder]')?.checked
    actions.persist()
  }
  form.onsubmit=e=>{e.preventDefault();$('optimize').click()}
  form.oninput=sync
  form.onchange=e=>{
    sync()
    if(e.target.name==='start'){delete draft.departure;actions.persist();actions.render()}
  }
  const manual=box.querySelector('[name=manualOrder]')
  if(manual)manual.onchange=sync
  $('chooseStart').onclick=()=>endpoint('Départ',p=>actions.update({origin:p}),true)
  $('chooseEnd').onclick=()=>endpoint('Dernière destination',p=>actions.update({endPoint:p}))
  if($('noEnd'))$('noEnd').onclick=()=>actions.update({endPoint:null})
  $('addStop').onclick=()=>addMenu(actions.add,draft)
  $('pickFavorites').onclick=()=>pickFavorites(actions.add,draft)
  if($('firstStop'))$('firstStop').onclick=$('addStop').onclick
  $('savePlan').onclick=actions.save
  $('sharePlan').onclick=actions.share
  $('startOver').onclick=actions.reset
  $('manage').onclick=()=>{
    const body=modal('Mes parcours')
    if(!plans.length)body.textContent='Enregistre ton premier parcours pour le retrouver ici.'
    for(const saved of plans){
      choice(body,saved.name,saved.stops.length+' étapes',()=>actions.open(saved))
    }
  }
  $('optimize').onclick=()=>{
    if(!form.reportValidity())return
    sync()
    if(!draft.stops.length)return $('addStop').click()
    if(!draft.origin)return $('chooseStart').click()
    actions.calculate()
  }
  box.querySelectorAll('[data-stop]').forEach(node=>{
    const i=+node.dataset.stop
    const p=draft.stops[i]
    const replace=updated=>{
      draft.stops[i]=updated
      actions.update({})
    }
    node.querySelector('[data-tool=edit]').onclick=()=>editStep(p,replace)
    node.querySelector('[data-tool=hours]').onclick=()=>editStopHours(p,replace)
    node.querySelector('[data-tool=remove]').onclick=()=>{
      draft.stops.splice(i,1)
      actions.update({})
    }
    for(const [name,delta] of [['up',-1],['down',1]]){
      node.querySelector('[data-tool='+name+']').onclick=()=>{
        draft.stops.splice(i,1)
        draft.stops.splice(i+delta,0,p)
        actions.update({manualOrder:true})
      }
    }
  })
}
