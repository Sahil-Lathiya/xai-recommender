import { useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { Package, Users, Activity, DollarSign, Info } from 'lucide-react'
import {
  getGlobalFeatureImportance,
  getModelOverview,
  MODEL_INFO,
  TOP_N,
  snapshotDate,
} from '../services/api'
import KPICard from '../components/Dashboard/KPICard'
import FeatureImportanceChart from '../components/Charts/FeatureImportanceChart'
import CategoryPie from '../components/Charts/CategoryPie'

const PAGE_VARIANTS = {
  hidden:  { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.4 } },
}

function SectionCard({ title, subtitle, children, className = '' }) {
  return (
    <div className={`card p-5 ${className}`}>
      <h3 className="text-slate-700 dark:text-slate-300 text-sm font-semibold uppercase tracking-wide">
        {title}
      </h3>
      {subtitle && <p className="text-slate-500 text-xs mt-1">{subtitle}</p>}
      <div className="mt-4">{children}</div>
    </div>
  )
}

function Fact({ label, value, accent = 'text-slate-900 dark:text-slate-100' }) {
  return (
    <div className="flex flex-col min-w-0">
      <span className="text-slate-500 text-xs uppercase tracking-wide">{label}</span>
      <span className={`font-bold text-base sm:text-lg ${accent}`}>{value}</span>
    </div>
  )
}

export default function Dashboard() {
  const overview = getModelOverview()
  const importance = useQuery({
    queryKey: ['global-feature-importance'],
    queryFn: getGlobalFeatureImportance,
    staleTime: Infinity,
  })
  const zeroImportance = (importance.data?.features || [])
    .filter((f) => f.importance_score === 0)
    .map((f) => f.description)

  return (
    <motion.div
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10"
      variants={PAGE_VARIANTS}
      initial="hidden"
      animate="visible"
    >
      {/* Header */}
      <div className="mb-8">
        <div className="flex flex-wrap items-center gap-3 mb-1">
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">Model &amp; Snapshot</h1>
          <span className="badge bg-slate-400/10 text-slate-600 dark:text-slate-300 border border-slate-400/20 text-xs">
            Static snapshot · {snapshotDate}
          </span>
        </div>
        <p className="text-slate-600 dark:text-slate-400 text-sm mt-1">
          What the demo is built from. Every figure on this page comes from the trained model
          files or the frozen snapshot; nothing is live.
        </p>
      </div>

      {/* KPI row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <KPICard title="Catalogue products" value={overview.catalogueSize} icon={Package} color="cyan" />
        <KPICard title="Demo personas" value={overview.personaCount} icon={Users} color="violet" />
        <KPICard title="SHAP explanations" value={overview.explanationCount} icon={Activity} color="amber" />
        <KPICard title="Runtime API cost" value={0} prefix="$" decimals={2} icon={DollarSign} color="green" />
      </div>

      {/* Model card */}
      <div className="card p-4 mb-6 grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Fact
          label="Model"
          value={`${MODEL_INFO.type} · ${MODEL_INFO.n_estimators} trees`}
          accent="text-cyan-600 dark:text-cyan-400"
        />
        <Fact label="Objective" value={`${MODEL_INFO.objective} · depth ${MODEL_INFO.max_depth}`} />
        <Fact label="Explainer" value="SHAP TreeExplainer" />
        <Fact label="Offline evaluation" value="Not published" accent="text-amber-600 dark:text-amber-400" />
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-4">
        <SectionCard
          title="Global Feature Importance"
          subtitle="XGBoost gain importance from the trained model (share of total)"
          className="lg:col-span-2"
        >
          <FeatureImportanceChart features={importance.data?.features || []} />
        </SectionCard>

        <SectionCard
          title="Category Distribution"
          subtitle={`Across all ${overview.recommendationCount} persona top-${TOP_N} recommendations`}
        >
          <CategoryPie data={overview.categoryDistribution} />
        </SectionCard>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard title="Top picks per persona" subtitle="The recommendations frozen in this snapshot">
          <div className="space-y-4">
            {overview.personaTopPicks.map((persona) => (
              <div key={persona.id}>
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                  {persona.emoji} {persona.name}
                </p>
                <ol className="space-y-1">
                  {persona.picks.map((pick) => (
                    <li key={pick.recommendation_id} className="flex items-center justify-between gap-3 text-xs">
                      <span className="text-slate-600 dark:text-slate-400 truncate">
                        {pick.rank}. {pick.product.name}
                      </span>
                      <span className="text-cyan-600 dark:text-cyan-400 font-semibold flex-shrink-0">
                        {pick.confidence_score}% match
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
        </SectionCard>

        <SectionCard title="How to read this demo">
          <ul className="space-y-3 text-sm text-slate-600 dark:text-slate-400">
            <li className="flex gap-2">
              <Info size={14} className="flex-shrink-0 mt-1 text-cyan-500" />
              <span>
                Scores come from the trained XGBoost ranker; SHAP values are exact TreeSHAP
                attributions that add up to each model score.
              </span>
            </li>
            <li className="flex gap-2">
              <Info size={14} className="flex-shrink-0 mt-1 text-cyan-500" />
              <span>
                After scoring, the API ranked products in a persona&apos;s most-interacted category
                three times higher. That boost is a business rule outside the model, so SHAP
                does not show it.
              </span>
            </li>
            <li className="flex gap-2">
              <Info size={14} className="flex-shrink-0 mt-1 text-cyan-500" />
              <span>
                &ldquo;Match %&rdquo; is the API&apos;s presentation of position within the top {TOP_N}
                (97&nbsp;→&nbsp;77). It is not a probability.
              </span>
            </li>
            {zeroImportance.length > 0 && (
              <li className="flex gap-2">
                <Info size={14} className="flex-shrink-0 mt-1 text-cyan-500" />
                <span>
                  {zeroImportance.join(' and ')} {zeroImportance.length > 1 ? 'have' : 'has'} zero
                  importance: the trained model never splits on {zeroImportance.length > 1 ? 'them' : 'it'}.
                </span>
              </li>
            )}
            <li className="flex gap-2">
              <Info size={14} className="flex-shrink-0 mt-1 text-amber-500" />
              <span>
                Trained locally on {MODEL_INFO.training_data.split(' (')[0]}. An earlier NDCG figure
                was withdrawn because its train/test split leaked holdout data, so no accuracy
                metric is shown.
              </span>
            </li>
            <li className="flex gap-2">
              <Info size={14} className="flex-shrink-0 mt-1 text-cyan-500" />
              <span>
                Plain-English summaries were written once by GPT-4o-mini from the SHAP reasons
                and frozen. The demo makes no API, database or LLM calls.
              </span>
            </li>
          </ul>
        </SectionCard>
      </div>
    </motion.div>
  )
}
