import { useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { Link } from 'react-router-dom'
import { ArrowLeft, Star, Package, BarChart3, History, AlertCircle, Loader2 } from 'lucide-react'
import { getPersonaProfile, TOP_N } from '../services/api'
import useAppStore from '../store/appStore'

const CATEGORY_COLORS = {
  Electronics: 'bg-cyan-400/15 text-cyan-600 dark:text-cyan-400 border-cyan-400/30',
  Books: 'bg-violet-400/15 text-violet-600 dark:text-violet-400 border-violet-400/30',
  Clothing: 'bg-pink-400/15 text-pink-600 dark:text-pink-400 border-pink-400/30',
  Home: 'bg-amber-400/15 text-amber-600 dark:text-amber-400 border-amber-400/30',
}

const CATEGORY_EMOJI = {
  Electronics: '📱',
  Books: '📚',
  Clothing: '👗',
  Home: '🏠',
}

const CATEGORY_BAR = {
  Electronics: 'bg-cyan-400',
  Books: 'bg-violet-400',
  Clothing: 'bg-pink-400',
  Home: 'bg-amber-400',
}

const ACTION_LABELS = {
  view:     { label: 'Viewed',   color: 'bg-slate-600/20 text-slate-500 dark:text-slate-400 border-slate-600/30' },
  click:    { label: 'Explored', color: 'bg-cyan-400/15 text-cyan-600 dark:text-cyan-400 border-cyan-400/30' },
  purchase: { label: 'Bought',   color: 'bg-emerald-400/15 text-emerald-600 dark:text-emerald-400 border-emerald-400/30' },
  rate:     { label: 'Rated',    color: 'bg-amber-400/15 text-amber-600 dark:text-amber-400 border-amber-400/30' },
}

function getInitials(name) {
  if (!name) return '?'
  return name.split(' ').map((w) => w[0]).join('').toUpperCase().slice(0, 2)
}

function StatCard({ icon: Icon, label, value, colorClass }) {
  return (
    <div className="card p-4 flex items-center gap-3">
      <div className={`w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 ${colorClass}`}>
        <Icon size={16} />
      </div>
      <div className="min-w-0">
        <p className="text-slate-500 text-xs">{label}</p>
        <p className="text-slate-900 dark:text-slate-100 font-bold text-sm truncate">{value}</p>
      </div>
    </div>
  )
}

function BackLink() {
  return (
    <Link
      to="/"
      className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400
                 hover:text-slate-900 dark:hover:text-slate-100
                 text-sm mb-6 w-fit transition-colors"
    >
      <ArrowLeft size={15} />
      Back to Recommendations
    </Link>
  )
}

export default function Profile() {
  const currentUser = useAppStore((s) => s.currentUser)

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['persona-profile', currentUser?.id],
    queryFn: () => getPersonaProfile(currentUser?.id),
    enabled: !!currentUser?.id,
    staleTime: Infinity,
    retry: false,
  })

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-32 gap-3 text-slate-500">
        <Loader2 size={28} className="animate-spin text-cyan-400" />
        <p className="text-sm">Loading persona…</p>
      </div>
    )
  }

  if (isError || !data) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10">
        <BackLink />
        <div className="card p-8 text-center">
          <AlertCircle size={28} className="text-red-400 mx-auto mb-3" />
          <p className="text-slate-700 dark:text-slate-300 font-medium text-sm">
            {error?.message || 'Could not load persona'}
          </p>
        </div>
      </div>
    )
  }

  const { stats } = data
  const favEmoji = CATEGORY_EMOJI[stats.favourite_category] || '🛍️'
  const ratingComment =
    stats.avg_rating_given >= 4.5 ? 'high standards'
    : stats.avg_rating_given >= 4.0 ? 'appreciates quality'
    : 'rates candidly'

  return (
    <motion.div
      className="max-w-3xl mx-auto px-4 sm:px-6 py-10"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
    >
      <BackLink />

      {/* Header card */}
      <div className="card p-6 mb-5 flex items-center gap-5">
        <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-cyan-400/20 border-2 border-cyan-400/40
                        flex items-center justify-center flex-shrink-0">
          <span className="text-2xl sm:text-3xl font-bold text-cyan-500 dark:text-cyan-400">{getInitials(data.name)}</span>
        </div>
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">{data.emoji} {data.name}</h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5">{data.tagline}</p>
          <p className="text-slate-400 dark:text-slate-500 text-xs mt-1">
            Demo persona · {data.email}
          </p>
        </div>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-5">
        <StatCard
          icon={Package}
          label="Interactions in history"
          value={stats.interactions}
          colorClass="bg-cyan-400/10 text-cyan-500 dark:text-cyan-400"
        />
        <StatCard
          icon={Star}
          label="Avg rating given"
          value={`${stats.avg_rating_given}★`}
          colorClass="bg-amber-400/10 text-amber-500 dark:text-amber-400"
        />
        <StatCard
          icon={BarChart3}
          label="Favourite category"
          value={`${favEmoji} ${stats.favourite_category}`}
          colorClass="bg-violet-400/10 text-violet-500 dark:text-violet-400"
        />
      </div>

      {/* Taste profile */}
      <div className="card p-5 mb-5">
        <h2 className="text-slate-600 dark:text-slate-300 text-sm font-semibold uppercase tracking-wide mb-4">
          Taste Profile
        </h2>
        <div className="flex items-center gap-3 p-3 rounded-lg bg-slate-100 dark:bg-slate-800/60
                        border border-slate-200 dark:border-slate-700/50 mb-3">
          <span className="text-2xl">{favEmoji}</span>
          <div>
            <p className="text-slate-900 dark:text-slate-100 font-semibold text-sm">{stats.user_summary}</p>
            <p className="text-slate-500 text-xs mt-0.5">The profile summary passed to the explanation prompt</p>
          </div>
        </div>
        <p className="text-slate-600 dark:text-slate-400 text-sm">
          Rates products{' '}
          <span className="text-amber-500 dark:text-amber-400 font-semibold">{stats.avg_rating_given}★</span>
          {' '}on average — {ratingComment}.
        </p>
      </div>

      {/* Recommendation breakdown */}
      <div className="card p-5 mb-5">
        <h2 className="text-slate-600 dark:text-slate-300 text-sm font-semibold uppercase tracking-wide mb-1">
          Recommendation Breakdown
        </h2>
        <p className="text-slate-400 dark:text-slate-500 text-xs mb-4">
          Categories across this persona&apos;s top {TOP_N} recommendations
        </p>
        <div className="space-y-3">
          {Object.entries(data.category_distribution).map(([cat, pct]) => (
            <div key={cat}>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-slate-700 dark:text-slate-300 text-xs font-medium">
                  {CATEGORY_EMOJI[cat] || '📦'} {cat}
                </span>
                <span className="text-slate-500 dark:text-slate-400 text-xs font-semibold">{pct}%</span>
              </div>
              <div className="w-full h-2 bg-slate-200 dark:bg-slate-700/50 rounded-full overflow-hidden">
                <motion.div
                  className={`h-full rounded-full ${CATEGORY_BAR[cat] || 'bg-slate-400'}`}
                  initial={{ width: 0 }}
                  animate={{ width: `${pct}%` }}
                  transition={{ duration: 0.8, delay: 0.2, ease: 'easeOut' }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Interaction history = model input */}
      <div className="card p-5">
        <div className="flex items-center gap-2 mb-1">
          <History size={14} className="text-slate-400 dark:text-slate-500" />
          <h2 className="text-slate-600 dark:text-slate-300 text-sm font-semibold uppercase tracking-wide">
            Interaction History
          </h2>
        </div>
        <p className="text-slate-400 dark:text-slate-500 text-xs mb-4">
          The seeded history the model used to build this persona&apos;s features
        </p>
        <div className="space-y-2">
          {data.history.map((item, i) => {
            const action = ACTION_LABELS[item.action_type] || ACTION_LABELS.view
            const p = item.product
            return (
              <motion.div
                key={`${item.product_id}-${i}`}
                className="flex items-center gap-3 p-3 rounded-lg
                           bg-slate-50 dark:bg-slate-800/40
                           border border-slate-200 dark:border-slate-700/30"
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.04 }}
              >
                <div className="w-11 h-11 rounded-lg overflow-hidden bg-slate-200 dark:bg-slate-700 flex-shrink-0">
                  <img src={p.image_url} alt="" className="w-full h-full object-cover" loading="lazy" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-slate-900 dark:text-slate-100 text-sm font-medium truncate">{p.name}</p>
                  <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                    <span className={`badge border text-xs ${CATEGORY_COLORS[p.category] || ''}`}>{p.category}</span>
                    <span className={`badge border text-xs ${action.color}`}>{action.label}</span>
                    {item.rating != null && (
                      <span className="text-amber-500 dark:text-amber-400 text-xs font-semibold">{item.rating}★</span>
                    )}
                  </div>
                </div>
                {p.amazon_url && (
                  <a
                    href={p.amazon_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-shrink-0 px-2.5 py-1 text-xs font-semibold text-white rounded-md
                               hover:opacity-90 transition-opacity"
                    style={{ backgroundColor: '#FF9900' }}
                  >
                    Buy ↗
                  </a>
                )}
              </motion.div>
            )
          })}
        </div>
      </div>
    </motion.div>
  )
}
