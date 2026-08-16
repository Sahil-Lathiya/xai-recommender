import { useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { Activity, Users, BarChart3, DollarSign, Loader2, AlertCircle } from 'lucide-react'
import {
  getDashboardStats,
  getModelPerformance,
  getGlobalFeatureImportance,
} from '../services/api'
import KPICard from '../components/Dashboard/KPICard'
import ModelPerformanceTable from '../components/Dashboard/ModelPerformanceTable'
import FeatureImportanceChart from '../components/Charts/FeatureImportanceChart'
import RecommendationsOverTime from '../components/Charts/RecommendationsOverTime'
import CategoryPie from '../components/Charts/CategoryPie'

const PAGE_VARIANTS = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.4 } },
}

function SectionCard({ title, children, className = '' }) {
  return (
    <div className={`card p-5 ${className}`}>
      <h3 className="text-slate-700 dark:text-slate-300 text-sm font-semibold uppercase tracking-wide mb-4">
        {title}
      </h3>
      {children}
    </div>
  )
}

function LoadingState() {
  return (
    <div className="flex flex-col items-center justify-center py-32 gap-3 text-slate-500">
      <Loader2 size={32} className="animate-spin text-cyan-500" />
      <p className="text-sm">Loading protected metrics…</p>
    </div>
  )
}

function ErrorState({ message }) {
  return (
    <div className="flex flex-col items-center justify-center py-32 gap-3 text-slate-500">
      <AlertCircle size={32} className="text-red-400" />
      <p className="text-sm text-slate-700 dark:text-slate-300">Dashboard unavailable</p>
      <p className="text-xs">{message}</p>
    </div>
  )
}

export default function Dashboard() {
  const stats = useQuery({
    queryKey: ['dashboard-stats'],
    queryFn: getDashboardStats,
    refetchInterval: 30_000,
  })
  const performance = useQuery({
    queryKey: ['model-performance'],
    queryFn: getModelPerformance,
    staleTime: 60_000,
  })
  const importance = useQuery({
    queryKey: ['global-feature-importance'],
    queryFn: getGlobalFeatureImportance,
    staleTime: 3_600_000,
  })

  if (stats.isLoading) return <LoadingState />
  if (stats.isError) return <ErrorState message={stats.error?.message} />

  const s = stats.data || {}
  const perf = performance.data || {}
  const imp = importance.data || {}

  return (
    <motion.div
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10"
      variants={PAGE_VARIANTS}
      initial="hidden"
      animate="visible"
    >
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-1">
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">System Dashboard</h1>
          <span className="badge bg-amber-400/10 text-amber-500 border border-amber-400/20 text-xs">
            Server-authorised admin view
          </span>
        </div>
        <p className="text-slate-600 dark:text-slate-400 text-sm mt-1">
          Observed usage metrics only; unavailable measurements are shown as unavailable.
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <KPICard title="Recommendations Today" value={s.total_recommendations_today ?? 0} icon={Activity} color="cyan" />
        <KPICard title="Total Users" value={s.total_users ?? 0} icon={Users} color="violet" />
        <KPICard title="Avg Confidence Score" value={s.avg_confidence_score ?? 0} unit="%" icon={BarChart3} color="amber" decimals={1} />
        <KPICard title="Estimated API Cost Today" value={s.estimated_api_cost_today_usd ?? 0} prefix="$" icon={DollarSign} color="green" decimals={4} />
      </div>

      <div className="card p-4 mb-6 flex flex-wrap items-center gap-6">
        <div className="flex flex-col">
          <span className="text-slate-500 text-xs uppercase tracking-wide">Leakage-safe NDCG@10</span>
          <span className="text-cyan-600 dark:text-cyan-400 font-bold text-xl">
            {s.model_ndcg_score == null ? 'Not published' : s.model_ndcg_score.toFixed(4)}
          </span>
        </div>
        <div className="w-px h-8 bg-slate-200 dark:bg-slate-700 hidden sm:block" />
        <div className="flex flex-col">
          <span className="text-slate-500 text-xs uppercase tracking-wide">Top Category Today</span>
          <span className="text-slate-900 dark:text-slate-100 font-bold text-xl">{s.top_category ?? 'No data'}</span>
        </div>
        <div className="w-px h-8 bg-slate-200 dark:bg-slate-700 hidden sm:block" />
        <div className="flex flex-col">
          <span className="text-slate-500 text-xs uppercase tracking-wide">Cache Utilisation</span>
          <span className="text-emerald-600 dark:text-emerald-400 font-bold text-xl">
            {s.cache_utilisation_pct != null ? `${s.cache_utilisation_pct}%` : '—'}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-4">
        <SectionCard title="Global Feature Importance" className="lg:col-span-2">
          {importance.isLoading ? <Loader2 size={20} className="animate-spin" /> : <FeatureImportanceChart features={imp.features || []} />}
        </SectionCard>
        <SectionCard title="Category Distribution"><CategoryPie /></SectionCard>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard title="Recommendation Activity (7 days)">
          {performance.isLoading ? <Loader2 size={20} className="animate-spin" /> : <RecommendationsOverTime days={perf.days || []} />}
        </SectionCard>
        <SectionCard title="Daily Observations">
          {performance.isLoading ? <Loader2 size={20} className="animate-spin" /> : <ModelPerformanceTable days={perf.days || []} />}
        </SectionCard>
      </div>
    </motion.div>
  )
}
