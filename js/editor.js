import {$,modal,close} from './ui.js'
import {weeklyHours,days,formatClock,twelve,schedule} from './schedule.js'
import {hoursSource,osmPlaceURL,shopWebsite} from './hours-source.js'

export function editor(store,plan,apply){
  modal('Horaires de la semaine','<p id="hoursSource"></p><div id="week"></div><p id="zone"></p><button class="primary" id="edit">Modifier les horaires</button>')
  $('hoursSource').textContent=hoursSource(store)
  const url=osmPlaceURL(store)
  if(url){
    const link=document.createElement('a')
    link.href=url
    link.target='_blank'
    link.rel='noopener noreferrer'
    link.textContent='Voir la fiche OpenStreetMap pour proposer une correction'
    $('hoursSource').append(' · ',link)
  }
  const site=shopWebsite(store)
  if(site){
    const link=document.createElement('a')
    link.href=site
    link.target='_blank'
    link.rel='noopener noreferrer'
    link.textContent='Consulter le site indiqué sur OpenStreetMap'
    $('hoursSource').append(' · ',link)
  }
  $('zone').textContent='Heure du magasin · '+store.zone
  if(!plan) $('week').textContent='Horaires absents ou incertains. Renseigne les créneaux habituels.'
  else plan.week.forEach(({name,hours},i)=>{
    const row=document.createElement('div')
    row.className='between'
    row.textContent=i?name:'Aujourd’hui'
    const b=document.createElement('b')
    b.textContent=hours
    row.append(b)
    $('week').append(row)
  })
  $('edit').onclick=()=>{
    const useTwelve=twelve
    try{
      formatClock(false)
      if(plan)plan=schedule(store,Date.now())
    }finally{formatClock(useTwelve)}
    modal('Modifier les horaires',`<form id="editForm">
    <p>Indique les heures locales. Une fin avant le début correspond au lendemain. Laisse vide les jours fermés. Pour 24 h/24, saisis 00:00 aux deux extrémités.</p>
    <label>Fuseau horaire <input id="zone" required></label>
    <button type="button" class="choice" id="copy">Appliquer le lundi à toute la semaine</button>
    <div id="rows"></div><p id="bad" role="alert"></p>
    <button class="primary">Enregistrer</button></form>`)
    $('zone').value=store.zone
    const rows=days.map((day,i)=>{
      const row=document.createElement('div')
      row.className='day'
      row.innerHTML='<div class="between"><strong>'+day+'</strong><button type="button">+ Créneau</button></div><div class="ranges"></div>'
      const ranges=row.lastElementChild
      function add(a='09:00',b='19:00'){
        const pair=document.createElement('div')
        pair.className='row'
        pair.innerHTML='<input aria-label="Ouverture" type="time" required> à <input aria-label="Fermeture" type="time" required><button type="button" aria-label="Supprimer le créneau">×</button>'
        pair.children[0].value=a
        pair.children[1].value=b
        pair.lastChild.onclick=()=>pair.remove()
        ranges.append(pair)
      }
      row.querySelector('button').onclick=()=>add()
      $('rows').append(row)
      const rangesToday = store.manual?.[i]
      if(rangesToday) rangesToday.forEach(pair=>add(...pair))
      else if(plan){
        const today=plan.week.find(w=>w.name===day)
        for(const range of today.hours.split(' · ')){
          if(range==='24 h/24') add('00:00','00:00')
          if(range.includes(' – ')) add(...range.replace('24:00','00:00').split(' – '))
        }
      } else if(i<6) add()
      const read=()=>Array.from(ranges.children,r=>[r.children[0].value,r.children[1].value])
      return {add,ranges,read}
    })
    $('copy').onclick=()=>rows.slice(1).forEach(row=>{
      row.ranges.replaceChildren()
      rows[0].read().forEach(pair=>row.add(...pair))
    })
    $('editForm').onsubmit=e=>{
      e.preventDefault()
      const manual=rows.map(row=>row.read())
      try{
        const hours=weeklyHours(manual)
        const zone=$('zone').value.trim()
        new Intl.DateTimeFormat('fr',{timeZone:zone})
        apply({...store,manual,hours,zone,fetched:Date.now()})
        close()
      }catch{$('bad').textContent='Vérifie les horaires et le fuseau, par exemple Europe/Paris.'}
    }
  }
}
