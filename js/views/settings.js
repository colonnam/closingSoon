import {clearTrips} from '../core/offline.js'
import {$,escape as esc,save,load,toast,decorate,modal} from '../ui.js'
import {recent,prefs,defaults,applyTheme,validatePlan,coordinates} from '../core/storage.js'
import {formatClock} from '../schedule.js'
import {select,numeric,check,transports,priorities} from '../planner/controls.js'
import {lookup} from './places.js'

let install
window.addEventListener('beforeinstallprompt',event=>{
  event.preventDefault()
  install=event
})
const keys=['history','favorites','draft','plans','prefs','active']
export function settingsView(){
  const page=$('settings')
  page.innerHTML=`<h1>Réglages</h1>
   <div class="tripColumns"><form id="preferences" class="card panel">
   <h2>Mes habitudes</h2>
   ${select('mode','Transport par défaut',transports,prefs.mode)}
   <div class="pair">${numeric('visit','Visite (min)',prefs.visit)}${numeric('min','Minimum auto (min)',prefs.min)}</div>
   <div class="pair">${select('priority','Priorité',priorities,prefs.priority,1)}${numeric('safety','Marge (min)',prefs.safety,0,120)}</div>
   ${numeric('radius','Rayon en km',prefs.radius,0.25,5).replace('type="number"','type="number" step="0.25"')}
   ${check('returnHome','Retour au départ par défaut',prefs.returnHome)}
   <button id="homeAddress" type="button" class="secondary">${esc(prefs.home?.name||'Choisir une adresse favorite')}</button>
   ${prefs.home?'<button id="forgetHome" type="button">Retirer cette adresse</button>':''}
   <h2>Affichage</h2>
   <div class="pair">${select('theme','Thème',['Système','Clair','Sombre'],['system','light','dark'].indexOf(prefs.theme))}${select('format','Format',['24 h','12 h'],prefs.format==='12'?1:0)}</div>
   ${check('alerts','Alertes et vibrations pendant le suivi',prefs.alerts)}
   <small>Garde le parcours ouvert. Les alertes dépendent du navigateur et des permissions.</small>
   <button class="primary">Enregistrer les préférences</button>
   <button id="resetPrefs" type="button">Réinitialiser les préférences</button>
   </form>
   <div class="stops"><section class="card panel"><h2>Sur mon téléphone</h2>
   <button class="secondary" id="install">Installer ClosingSoon</button>
   <button id="updateApp">Rechercher une mise à jour</button>
   <small id="network" role="status"></small>
   </section>
   <section class="card panel"><h2>Mes données</h2>
   <p>Les sauvegardes peuvent inclure des adresses et la dernière position enregistrée pour un parcours.</p>
   <button id="backup" class="secondary">Exporter en JSON</button>
   <label>Restaurer une sauvegarde<input type="file" id="restore" accept="application/json,.json"></label>
   <button id="wipeRecent">Effacer les recherches récentes</button>
   <button id="wipe" class="danger">Supprimer toutes mes données</button>
   <button id="privacy">Confidentialité et services</button>
   </section></div></div>`
  decorate(page)
  const form=$('preferences')
  function persist(){
    save('prefs',prefs)
    applyTheme()
    formatClock(prefs.format==='12')
    toast('Préférences enregistrées')
  }
  $('homeAddress').onclick=()=>lookup('Adresse favorite',p=>{
    prefs.home=p
    persist()
    $('homeAddress').textContent=p.name
  },true)
  if($('forgetHome'))$('forgetHome').onclick=()=>{prefs.home=null;persist();settingsView()}
  form.onsubmit=async e=>{
    e.preventDefault()
    const data=new FormData(form)
    for(const k of ['mode','visit','priority','min','safety','radius'])prefs[k]=+data.get(k)
    prefs.returnHome=data.has('returnHome')
    prefs.alerts=data.has('alerts')
    prefs.format=data.get('format')==='1'?'12':'24'
    prefs.theme=['system','light','dark'][+data.get('theme')]
    if(prefs.alerts && window.Notification?.permission==='default')await Notification.requestPermission().catch(()=>{})
    persist()
  }
  $('resetPrefs').onclick=()=>{
    if(!confirm('Revenir aux préférences initiales ?'))return
    Object.assign(prefs,defaults,{theme:'system'})
    persist()
    settingsView()
  }
  $('install').onclick=async()=>{
    if(install){await install.prompt();install=null;return}
    modal('Installer ClosingSoon','<p>Sur iPhone, ouvre cette page dans Safari, touche Partager puis « Sur l’écran d’accueil ».</p><p>Sur Android, ouvre le menu de Chrome puis « Installer l’application » ou « Ajouter à l’écran d’accueil ».</p>')
  }
  $('updateApp').onclick=async()=>{
    try{
      const registration=await navigator.serviceWorker.getRegistration()
      await registration.update()
      toast('Vérification terminée. Recharge la page pour actualiser le site.')
    }catch{toast('Vérification indisponible hors connexion.')}
  }
  $('privacy').onclick=()=>$('help').click()
  $('network').textContent=navigator.onLine?'En ligne':'Hors connexion · données enregistrées'
  $('backup').onclick=()=>{
    const data=Object.fromEntries(keys.map(k=>[k,load(k,null)]))
    const link=document.createElement('a')
    link.href=URL.createObjectURL(new Blob([JSON.stringify({version:2,...data})],{type:'application/json'}))
    link.download='closingsoon.json'
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),1000)
  }
  $('restore').onchange=async e=>{
    const file=e.target.files[0]
    if(!file)return
    try{
      if(file.size>5000000)throw Error('Fichier trop volumineux.')
      const data=JSON.parse(await file.text())
      if(data.version!==2)throw Error('Version inconnue.')
      for(const shop of [...(data.history||[]),...(data.favorites||[])]){
        if(!shop||typeof shop.name!=='string'||shop.lat!=null&&!coordinates(shop))throw Error('Magasin invalide.')
        new Intl.DateTimeFormat('fr',{timeZone:shop.zone})
      }
      for(const p of [...(data.plans||[]),data.draft,data.active?.original,data.active?.draft].filter(Boolean))validatePlan(p)
      if(!['favorites','history','plans'].every(k=>data[k]==null||Array.isArray(data[k])))throw Error('Liste invalide.')
      if(data.active && (!data.active.plan?.rows?.length||!data.active.draft))throw Error('Suivi invalide.')
      if(!confirm('Remplacer les données locales par cette sauvegarde ?'))return
      const previous=keys.map(k=>localStorage.getItem('cs-'+k))
      try{keys.forEach(k=>localStorage.setItem('cs-'+k,JSON.stringify(data[k]??null)))}
      catch(e){
        keys.forEach((k,i)=>previous[i]==null?localStorage.removeItem('cs-'+k):localStorage.setItem('cs-'+k,previous[i]))
        throw e
      }
      location.reload()
    }catch(e){toast('Import impossible · '+e.message)}
  }
  $('wipeRecent').onclick=()=>{recent.length=0;save('history',[]);toast('Historique effacé')}
  $('wipe').onclick=async()=>{
    if(!confirm('Effacer les magasins, les parcours, le suivi et les préférences de cet appareil ?'))return
    await clearTrips()
    for(const k of [...keys,'dark','current'])localStorage.removeItem('cs-'+k)
    location.hash='home'
    location.reload()
  }
}
