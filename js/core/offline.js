// Only explicitly saved itineraries are indexed. Service requests and map tiles
// stay out of the installation cache.
function access(mode,operation){
  return new Promise((resolve,reject)=>{
    const open=indexedDB.open('closingsoon-plans',1)
    open.onupgradeneeded=()=>open.result.createObjectStore('routes')
    open.onerror=()=>reject(open.error)
    open.onsuccess=()=>{
      const db=open.result
      const tx=db.transaction('routes',mode)
      const req=operation(tx.objectStore('routes'))
      tx.oncomplete=()=>{db.close();resolve(req.result)}
      tx.onabort=()=>{db.close();reject(tx.error)}
    }
  })
}
export async function archive(run){
  const id=run?.original?.savedId
  if(!id || run.running || !run.plan.rows.length)return
  try{
    await access('readwrite',s=>s.put({...run,storedAt:Date.now()},id))
  }catch{document.getElementById('liveError')?.append(' Espace insuffisant pour le détail hors ligne.')}
}
export const readTrip=id=>access('readonly',s=>s.get(id))
export const deleteTrip=id=>access('readwrite',s=>s.delete(id)).catch(()=>{})
export const clearTrips=()=>access('readwrite',s=>s.clear()).catch(()=>{})
