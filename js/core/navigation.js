import {$,close} from '../ui.js'
const sections=['home','favorites','planner','settings','shop']
export function navigate(page){
  if(location.hash==='#'+page)window.dispatchEvent(new Event('hashchange'))
  else location.hash=page
}
export function navigation(render){
  function change(){
    const hash=location.hash.slice(1)
    const page=sections.includes(hash)?hash:'home'
    close()
    for(const name of sections)$(name).hidden=name!==page
    document.querySelectorAll('#tabs a').forEach(a=>{
      if(a.hash==='#'+(page==='shop'?'home':page))a.setAttribute('aria-current','page')
      else a.removeAttribute('aria-current')
    })
    $('searchBox').hidden=!['home','shop'].includes(page)
    if(page==='home')document.querySelector('main').prepend($('searchBox'))
    else $('shop').prepend($('searchBox'))
    render(page)
    window.scrollTo(0,0)
  }
  addEventListener('hashchange',change)
  change()
}
