export function conflictTitle(plan){
  return plan.exact?'Contraintes incompatibles':'Solution complète introuvable'
}

export function conflictMessage(plan){
  return plan.exact?'Étapes obligatoires en conflit. Essaie un départ plus tôt, une visite plus courte, un autre transport ou une autre priorité.':'Aucune solution incluant toutes les étapes obligatoires trouvée dans le temps de calcul. Essaie moins de magasins ou ajuste les contraintes.'
}
