let lastRequest=0
export function suggestions(input,form,origin){
  const list=document.createElement('div')
  list.className='suggestions'
  list.hidden=true
  list.id='suggestions-'+Math.random().toString(36).slice(2)
  list.setAttribute('role','listbox')
  input.setAttribute('role','combobox')
  input.setAttribute('aria-autocomplete','list')
  input.setAttribute('aria-controls',list.id)
  input.setAttribute('aria-expanded','false')
  form.classList.add('suggestionForm')
  form.append(list)
  let timer,controller,sequence=0,selected=-1
  function hide(){list.hidden=true;input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');selected=-1}
  function cancel(){clearTimeout(timer);controller?.abort();sequence++;hide()}
  input.addEventListener('input',()=>{
    cancel()
    const query=input.value.trim(),current=sequence
    if(query.length<3)return
    timer=setTimeout(async()=>{
      try{
        const point=await origin()
        if(sequence!==current || !input.isConnected || document.activeElement!==input)return
        const delay=Math.max(0,1200-(Date.now()-lastRequest))
        if(delay)await new Promise(resolve=>setTimeout(resolve,delay))
        if(sequence!==current || !input.isConnected || document.activeElement!==input)return
        controller=new AbortController()
        const params=new URLSearchParams({q:query,limit:'7',lang:'fr'})
        if(point){params.set('lat',point.lat.toFixed(2));params.set('lon',point.lon.toFixed(2))}
        lastRequest=Date.now()
        const response=await fetch('https://photon.komoot.io/api/?'+params,{signal:controller.signal,credentials:'omit'})
        if(!response.ok)throw Error('Suggestions indisponibles')
        const data=await response.json()
        if(sequence!==current || document.activeElement!==input || !input.isConnected)return
        list.replaceChildren()
        for(const feature of data.features||[]){
          const p=feature.properties||{},name=p.name||p.street
          if(!name)continue
          const label=[p.street,p.housenumber,p.postcode,p.city||p.district,p.country].filter(Boolean).join(' ')
          const btn=document.createElement('button')
          btn.type='button';btn.className='suggestion';btn.setAttribute('role','option');btn.id=list.id+'-'+list.childElementCount
          const strong=document.createElement('strong');strong.textContent=name
          const small=document.createElement('small');small.textContent=label
          btn.append(strong,small)
          btn.addEventListener('mousedown',e=>e.preventDefault())
          btn.onclick=()=>{input.value=[name,p.housenumber,p.street,p.city||p.district].filter(Boolean).join(' ');cancel();form.requestSubmit()}
          list.append(btn)
        }
        list.hidden=!list.childElementCount
        input.setAttribute('aria-expanded',String(!list.hidden))
      }catch(error){if(error.name!=='AbortError' && sequence===current)hide()}
    },600)
  })
  input.addEventListener('keydown',e=>{
    const rows=[...list.querySelectorAll('button')]
    if(e.key==='Escape'){cancel();return}
    if(!rows.length||list.hidden)return
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      e.preventDefault();selected=(selected+(e.key==='ArrowDown'?1:-1)+rows.length)%rows.length
      rows.forEach((row,i)=>row.setAttribute('aria-selected',String(i===selected)))
      input.setAttribute('aria-activedescendant',rows[selected].id)
      rows[selected].scrollIntoView({block:'nearest'})
    }else if(e.key==='Enter'&&selected>=0){e.preventDefault();rows[selected].click()}
  })
  input.addEventListener('blur',()=>setTimeout(()=>{if(!form.contains(document.activeElement))cancel()},150))
  form.addEventListener('submit',cancel)
  return cancel
}
