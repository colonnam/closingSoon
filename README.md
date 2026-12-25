# ClosingSoon

[Ouvrir le site](https://colonnam.github.io/closingSoon/)

Recherche un magasin par son nom et sa ville ou sélectionne une adresse puis un commerce dans un rayon de 250 m. « Voir les horaires » ouvre la semaine et l’éditeur de créneaux. Le point de départ se règle dans « Ton trajet ». La position GPS demande un accord explicite. L’exemple initial utilise des horaires fictifs et trois trajets de démonstration enregistrés à Paris.

La barre suit le créneau actuel. La durée du trajet et le temps souhaité sur place occupent la partie qui suit l’heure courante. L’heure de départ limite correspond à la fermeture moins ces deux durées. Le calcul se base sur le fuseau estimé du commerce, modifiable dans les horaires. La carte et les heures estimées sont indicatives. Les horaires exceptionnels dépendent des données du commerce. Le vélo et la voiture ne tiennent pas compte du trafic en direct.

## Lancer et tester

Les fichiers statiques sont versionnés. Un serveur HTTP local suffit pour afficher le site.

```sh
npm start
```

Ouvrir [localhost](http://127.0.0.1:8080/). Le serveur utilise Python 3. Pour modifier les modules, installer Node 22 ou supérieur et reconstruire le fichier livré.

```sh
npm ci
npm run build
npm test
```

Les tests de navigation utilisent Chrome et Playwright avec le serveur local démarré. Ils interrogent les services externes à partir de lieux publics à Paris. Le test mobile simule la position. Une URL HTTPS peut être passée en argument pour vérifier un déploiement.

```sh
node tests/browser.mjs
node tests/mobile.mjs
```

GitHub Pages publie la racine de main en HTTPS. Après modification du JavaScript, inclure vendor/app.js reconstruit dans le commit. Les chemins relatifs permettent l’hébergement sous un sous-répertoire. Le manifeste permet l’installation depuis le menu du navigateur ou le partage vers l’écran d’accueil sur iOS.

## Services et stockage

- [Nominatim](https://operations.osmfoundation.org/policies/nominatim/) reçoit la recherche à la validation. Le navigateur met en cache les résultats en mémoire et espace les appels. La limite publique d’une requête par seconde s’applique à l’ensemble du site. Pour augmenter la fréquentation, configurer un fournisseur adapté dans js/config.js.
- [Overpass](https://wiki.openstreetmap.org/wiki/Overpass_API) reçoit le centre de la recherche à proximité. Un second serveur prend le relais en cas de panne. Les heures proviennent de la clé opening_hours.
- [OSRM FOSSGIS](https://routing.openstreetmap.de/about.html) reçoit les deux points, journalise les requêtes et estime distance, tracé et durée. Le navigateur espace les demandes des trois modes. Les temps peuvent varier selon les conditions réelles. Un clic sur la navigation ouvre Google Maps.
- [OpenStreetMap](https://www.openstreetmap.org/copyright) fournit les données sous ODbL et les [tuiles](https://operations.osmfoundation.org/policies/tiles/). La carte demande les zones affichées. © contributeurs OpenStreetMap. Les exemples de tracés proviennent d’OSRM et d’OpenStreetMap.
- Favoris, magasins récents et thème sont stockés localement. Les points GPS restent en mémoire pendant la consultation. Le service worker conserve les ressources locales. Hors connexion, la saisie manuelle et les magasins sauvegardés restent disponibles. Les recherches, les fonds de carte et les nouveaux itinéraires demandent Internet.

## Sources et licences

Les sources de l’interface se trouvent dans js et css. Le script build.mjs assemble le site avec esbuild. Les versions exactes des dépendances sont verrouillées dans package-lock.json. Les licences des polices DM Sans et Space Grotesk, des icônes Lucide, de Leaflet, de la gestion des fuseaux et des horaires sont dans vendor. La bibliothèque [opening_hours.js](https://github.com/opening-hours/opening_hours.js) est utilisée sous LGPL v3. Les sources de la version utilisée sont accessibles via npm ci dans node_modules/opening_hours. La commande npm run build permet de reconstruire le site avec une version modifiée.

