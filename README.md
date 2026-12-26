# ClosingSoon

ClosingSoon aide à déterminer quand partir pour un commerce et à organiser plusieurs visites selon leurs horaires, leur priorité et le temps disponible. L’interface est adaptée aux smartphones et fonctionne sur GitHub Pages.

Le point de départ, les favoris, les réglages, les brouillons et les parcours sont conservés dans le navigateur. Les parcours enregistrés et leur dernier résultat calculé peuvent être consultés hors connexion. Les nouveaux calculs, les fonds de carte et les recherches utilisent des services externes.

## Utilisation

La recherche accepte le nom d’un commerce ou une adresse. Les résultats sont triés par distance à vol d’oiseau depuis la zone choisie, l’adresse favorite ou une position déjà autorisée. Sans GPS, utilise « Choisir une ville ». Dans Parcours, « Favoris » permet de sélectionner plusieurs magasins à la fois. Une adresse peut ouvrir la liste des commerces voisins. Depuis une fiche, le cœur ajoute le commerce aux favoris et le bouton « Ajouter au parcours » le place dans le brouillon.

Dans l’onglet Parcours, choisis le départ, les magasins, le moyen de transport et la marge de sécurité. Chaque visite reçoit une priorité entre 1 et 10 et une durée fixe ou automatique. La priorité 10 est obligatoire. Les autres priorités sont comparées strictement de la plus haute à la plus basse. Lorsque des étapes obligatoires sont incompatibles, le résultat le signale et ne démarre pas silencieusement.

Le planificateur retient les créneaux déjà ouverts ou commençant le jour du départ, dans le fuseau de chaque commerce. En cas de départ après minuit pendant un service de nuit, seule la fin de ce service est retenue. Par exemple, à 1 h 49, une brasserie qui ferme à 2 h et rouvre à 6 h doit être visitée avant 2 h. Une réouverture le lendemain est exclue. La dernière visite doit finir avant la fermeture, marge comprise. Le retour peut suivre la fermeture, dans la limite de l’heure de fin facultative. Pour un commerce ouvert en continu sans autre contrainte, la durée automatique reste au minimum si aucun maximum n’est donné. La durée automatique réserve d’abord le minimum, puis répartit le temps restant en fonction des priorités. Les maximums individuels sont calculés séparément à partir des durées recommandées des autres visites. Ils ne sont donc pas nécessairement cumulables.

Le suivi propose de confirmer l’arrivée et la fin d’une visite, d’ajouter cinq minutes, de passer une étape, de mettre en pause ou de recalculer. Les alertes dépendent du navigateur et de ses permissions. Garde l’application ouverte pendant le suivi.

Les horaires OpenStreetMap peuvent être absents ou dépassés. Ils restent modifiables sur chaque fiche ou étape. Les durées OSRM sont indicatives et ne comprennent pas le trafic en temps réel. Les services publics limitent leur fréquentation et peuvent devenir indisponibles.

La procédure de vérification sur téléphone se trouve dans [tests/telephones.md](tests/telephones.md). Les tests sur appareils réels complètent les tests automatisés et doivent être effectués séparément sur iPhone et Android.

## Développement

```sh
npm ci
npm run build
npm test
npm start
```

Ouvre http://127.0.0.1:8080/. Le serveur de développement nécessite Python 3. Les sources JavaScript sont assemblées dans vendor/app.js et vendor/worker.js. Exécute la compilation et inclus les fichiers générés après une modification des sources.

Les tests du parcours complet utilisent Playwright et des réponses cartographiques simulées. Démarre un serveur local sur le port 8216, puis lance la commande suivante.

```sh
node tests/trip.mjs
```

Le test peut recevoir une URL et un moteur en arguments, par exemple `node tests/trip.mjs http://127.0.0.1:8216/ webkit`. Les autres tests navigateur vérifient les services réels et demandent une connexion réseau.

## Architecture et calcul

Le code d’interface est dans js/views, la navigation et le stockage dans js/core, et le planificateur dans js/planner. L’optimisation s’exécute dans un Web Worker. La recherche exacte est utilisée pour les petits parcours. Pour les ensembles plus importants, une limite de temps et une recherche approchée préservent la réactivité. L’interface précise si l’optimum est prouvé pour les durées minimales ou si elle présente la meilleure solution trouvée.

Les durées proviennent d’une matrice OSRM asymétrique. Les créneaux d’ouverture, pauses, jours fériés disponibles, changements de date et fuseaux sont calculés avec opening_hours.js. Les dates saisies dans le formulaire utilisent le fuseau de l’appareil. Les heures de chaque commerce sont affichées dans son fuseau.

## Données et services

- Photon reçoit les textes saisis pour les suggestions et, si disponible, une position arrondie au centième de degré.
- Nominatim reçoit les recherches et, pour une recherche locale, une zone centrée sur des coordonnées arrondies au centième de degré.
- Overpass reçoit le centre et la zone de recherche des commerces proches.
- OSRM FOSSGIS reçoit les coordonnées des points d’un trajet ou d’une matrice et journalise ses requêtes.
- OpenStreetMap reçoit les demandes de tuiles de carte. Données © contributeurs OpenStreetMap, sous ODbL.
- Google Maps s’ouvre uniquement lorsque l’utilisateur choisit une navigation externe.

La position GPS utilisée dans un parcours est stockée sur l’appareil avec celui-ci. Elle est retirée lors du partage du parcours. Les adresses de magasins et les horaires sont inclus dans le lien partagé. Les réglages permettent l’export JSON et l’effacement des données locales.

Les services sont configurés dans js/config.js. Leurs conditions et limites doivent être respectées à l’échelle de l’application. Les suggestions utilisent Photon et les recherches validées utilisent Nominatim.

## Licences

Les licences des polices DM Sans et Space Grotesk, des icônes Lucide, de Leaflet, de la gestion des fuseaux et des horaires sont dans vendor. La bibliothèque opening_hours.js est distribuée sous LGPL v3. Les sources exactes sont installées par npm ci et le site peut être reconstruit avec une version modifiée.
