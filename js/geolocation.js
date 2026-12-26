export async function locate(){
  if(!navigator.geolocation)throw Error('Localisation indisponible ici. Ouvre le site dans un navigateur et utilise une adresse si nécessaire.')
  const attempt=options=>new Promise((resolve,reject)=>navigator.geolocation.getCurrentPosition(resolve,reject,options))
  let position
  try{
    position=await attempt({enableHighAccuracy:true,maximumAge:0,timeout:8000})
  }catch(error){
    if(error.code===1)throw Error('Accès à la position refusé. Autorise la localisation pour ce site dans les réglages du navigateur et de l’appareil, ou saisis une adresse.')
    try{
      position=await attempt({enableHighAccuracy:false,maximumAge:60000,timeout:10000})
    }catch(fallback){
      if(fallback.code===1)throw Error('Accès à la position refusé. Autorise la localisation pour ce site dans les réglages du navigateur et de l’appareil, ou saisis une adresse.')
      throw Error('Position introuvable. Vérifie la localisation de ton appareil ou saisis une adresse de départ.')
    }
  }
  const {coords}=position
  return {lat:coords.latitude,lon:coords.longitude,accuracy:Math.ceil(coords.accuracy)}
}
