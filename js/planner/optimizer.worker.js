import {optimize} from './optimizer.js'
self.onmessage=({data})=>{
  try{
    const result=optimize(data,progress=>postMessage({progress}))
    postMessage({result})
  }catch(error){postMessage({error:error.message})}
}
