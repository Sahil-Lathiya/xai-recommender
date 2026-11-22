/**
 * Static demo data layer.
 *
 * The FastAPI backend, Supabase database and OpenAI integration have been
 * retired. Every value the UI shows comes from src/data/demo-snapshot.json:
 * a frozen snapshot of real output from the trained XGBoost ranker, its exact
 * SHAP attributions and one cached GPT-4o-mini summary per recommendation,
 * generated offline by scripts/build_static_demo.py.
 *
 * Function names and response shapes match the old REST client, so pages and
 * hooks are unchanged. Nothing in this module performs a network request.
 */
import snapshot from '../data/demo-snapshot.json'

const productsById = Object.fromEntries(snapshot.catalogue.map((p) => [p.id, p]))
const personasById = Object.fromEntries(snapshot.personas.map((p) => [p.id, p]))

export const TOP_N = snapshot.meta.top_n
export const CATALOGUE_SIZE = snapshot.catalogue.length
export const SNAPSHOT_META = snapshot.meta
export const MODEL_INFO = snapshot.model
export const CATEGORIES = [...new Set(snapshot.catalogue.map((p) => p.category))]
export const PERSONAS = snapshot.personas.map(({ id, name, email, emoji, tagline }) => ({
  id, name, email, emoji, tagline,
}))

export const snapshotDate = new Date(snapshot.meta.generated_at).toLocaleDateString('en-GB', {
  day: 'numeric', month: 'short', year: 'numeric',
})

function toCard(entry) {
  return {
    recommendation_id: entry.rec_id,
    product: productsById[entry.product_id],
    score: entry.score,
    confidence_score: entry.confidence_score ?? null,
    rank: entry.rank,
    total_ranked: CATALOGUE_SIZE,
    in_top_n: entry.rank <= TOP_N,
    top_reason: entry.top_reason,
  }
}

const notFound = (message) => Promise.reject(new Error(message))

export const getRecommendations = (userId, limit = TOP_N) => {
  const persona = personasById[userId]
  if (!persona) return notFound('Unknown demo persona')
  return Promise.resolve({
    user_id: userId,
    recommendations: persona.ranking.slice(0, Math.min(limit, TOP_N)).map(toCard),
    is_new_user: false,
  })
}

/** Search the fixed catalogue; results keep the persona's model ranking order. */
export const searchCatalogue = (userId, query = '', category = null) => {
  const persona = personasById[userId]
  if (!persona) return []
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean)
  return persona.ranking
    .filter((entry) => {
      const p = productsById[entry.product_id]
      if (category && p.category !== category) return false
      const haystack = `${p.name} ${p.category} ${p.description ?? ''}`.toLowerCase()
      return terms.every((t) => haystack.includes(t))
    })
    .map(toCard)
}

export const getExplanation = (recommendationId) => {
  const e = snapshot.explanations[recommendationId]
  if (!e) return notFound('This explanation is not part of the demo snapshot')
  return Promise.resolve({
    ...e,
    product: productsById[e.product_id],
    persona_name: personasById[e.persona_id]?.name,
    total_ranked: CATALOGUE_SIZE,
    llm_explanation: e.llm_explanation ?? null,
    powered_by: e.summary_source === 'gpt-4o-mini'
      ? 'XGBoost + SHAP + GPT-4o-mini · static snapshot'
      : 'XGBoost + SHAP · static snapshot',
  })
}

export const getGlobalFeatureImportance = () =>
  Promise.resolve({ features: snapshot.global_importance })

export const getPersonaProfile = (userId) => {
  const persona = personasById[userId]
  if (!persona) return notFound('Unknown demo persona')
  const top = persona.ranking.slice(0, TOP_N)
  const counts = {}
  top.forEach((r) => {
    const cat = productsById[r.product_id].category
    counts[cat] = (counts[cat] || 0) + 1
  })
  return Promise.resolve({
    ...persona,
    category_distribution: Object.fromEntries(
      Object.entries(counts).map(([cat, n]) => [cat, Math.round((n / top.length) * 1000) / 10])
    ),
    top_recommendations: top.map(toCard),
    history: persona.history.map((h) => ({ ...h, product: productsById[h.product_id] })),
  })
}

/** Aggregates for the Model page, all derived from the snapshot. */
export const getModelOverview = () => {
  const counts = {}
  let confidenceSum = 0
  let recs = 0
  snapshot.personas.forEach((persona) => {
    persona.ranking.slice(0, TOP_N).forEach((r) => {
      const cat = productsById[r.product_id].category
      counts[cat] = (counts[cat] || 0) + 1
      confidenceSum += r.confidence_score
      recs += 1
    })
  })
  return {
    catalogueSize: CATALOGUE_SIZE,
    personaCount: snapshot.personas.length,
    featureCount: snapshot.model.features.length,
    recommendationCount: recs,
    explanationCount: Object.keys(snapshot.explanations).length,
    avgMatch: recs ? confidenceSum / recs : 0,
    categoryDistribution: Object.entries(counts).map(([name, value]) => ({ name, value })),
    personaTopPicks: snapshot.personas.map((p) => ({
      id: p.id,
      name: p.name,
      emoji: p.emoji,
      picks: p.ranking.slice(0, TOP_N).map(toCard),
    })),
  }
}

// Interaction tracking needed the live API; in the static demo it is a no-op.
export const recordInteraction = () => Promise.resolve({ recorded: false })
export const trackInteraction = () => {}
