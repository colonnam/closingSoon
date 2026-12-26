export function upsertPlan(plans,plan,title,makeId=()=>crypto.randomUUID()){
  const updated=structuredClone(plan)
  updated.name=title
  updated.savedId??=makeId()
  const index=plans.findIndex(item=>item.savedId===updated.savedId)
  if(index<0)plans.push(updated)
  else plans[index]=updated
  return updated
}
