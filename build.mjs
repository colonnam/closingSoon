import {build} from 'esbuild'
import {copyFileSync} from 'node:fs'

for (const name of ['dm-sans','space-grotesk']) {
  copyFileSync('node_modules/@fontsource-variable/'+name+'/files/'+name+'-latin-wght-normal.woff2','assets/'+name+'.woff2')
  copyFileSync('node_modules/@fontsource-variable/'+name+'/LICENSE','vendor/'+name+'.txt')
}
for(const name of ['leaflet.css','leaflet.js']) copyFileSync('node_modules/leaflet/dist/'+name,'vendor/'+name)
copyFileSync('node_modules/leaflet/LICENSE','vendor/leaflet.txt')
copyFileSync('node_modules/opening_hours/LICENSES/LGPL-3.0-only.txt','vendor/opening_hours.txt')
await build({entryPoints:['js/app.js'],bundle:true,minify:true,outfile:'vendor/app.js',legalComments:'eof'})

for(const lib of ['lucide','i18next']){
  copyFileSync('node_modules/'+lib+'/LICENSE','vendor/'+lib.split('/').pop()+'.txt')
}
copyFileSync('node_modules/@date-fns/tz/LICENSE.md','vendor/tz.txt')
copyFileSync('node_modules/@photostructure/tz-lookup/LICENSE','vendor/tz-lookup.txt')

await build({entryPoints:['js/planner/optimizer.worker.js'],bundle:true,minify:true,outfile:'vendor/worker.js'})
