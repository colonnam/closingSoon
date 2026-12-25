export function locate(){
  return new Promise((resolve,reject)=>{
    if(!navigator.geolocation) return reject(Error('Localisation indisponible sur cet appareil.'))
    navigator.geolocation.getCurrentPosition(({coords})=>{
      resolve({lat:coords.latitude,lon:coords.longitude,accuracy:Math.ceil(coords.accuracy)})
    },err=>reject(Error(err.code===1?'Accès à la position refusé.':'Position indisponible.')),
    {enableHighAccuracy:true,maximumAge:0,timeout:12000})
  })
}
