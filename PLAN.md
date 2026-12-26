# ClosingSoon — plan de correction

## 1. Recherche et ajout au parcours

- [x] Chercher les commerces dans la zone choisie puis les classer par distance à vol d’oiseau. Permettre le choix d’une ville sans GPS. Tester deux « Super U » renvoyés dans l’ordre inverse des distances et une recherche hors zone.
- [x] Ajouter plusieurs favoris depuis Parcours, sans doublons. Tester une liste vide, un magasin déjà ajouté et l’annulation.

## 2. Confidentialité du partage — priorité haute

- [ ] Dans js/planner/runner.js, assainir le départ et le retour, y compris après recalcul et modification. Ne partager que les champs nécessaires.
- [ ] Tester avec une position fictive, retour activé, recalcul, modification, sauvegarde puis partage depuis chaque écran. Vérifier le lien décodé et sa réouverture sur un autre appareil.

## 3. Suivi en temps réel

- [ ] Distinguer « 5 min de retard » en route et « Rester 5 min de plus » sur place. Vérifier que le premier bouton ne confirme jamais l’arrivée.
- [ ] Conserver le magasin en cours et le temps déjà passé lors d’une actualisation GPS, d’une pause et d’une reprise. Vérifier le retour après avoir passé la dernière étape.
- [ ] Rejouer les cas de fermeture avec marge, de visite obligatoire et de service de nuit après chaque changement.

## 4. Explications et fiabilité

- [ ] Distinguer une impossibilité prouvée d’une recherche interrompue faute de temps. Vérifier les libellés sur 8, 15 et 50 magasins.
- [ ] Isoler les transitions de suivi, la préparation du partage et la sauvegarde dans des fonctions testables. Garder les tests des scénarios précédents.
- [ ] Vérifier le parcours complet, la reprise hors ligne et le mode mobile avec clavier ouvert. Compléter les essais sur téléphone selon tests/telephones.md quand les appareils sont disponibles.
