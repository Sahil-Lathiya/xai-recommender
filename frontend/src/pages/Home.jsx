import { Component, useMemo, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { AlertCircle, Info, Search, X } from 'lucide-react'
import { clsx } from 'clsx'
import { useRecommendations } from '../hooks/useRecommendations'
import ProductCard from '../components/ProductCard/ProductCard'
import SkeletonCard from '../components/ProductCard/SkeletonCard'
import ExplanationPanel from '../components/ExplanationPanel/ExplanationPanel'
import useAppStore, { DEMO_USERS } from '../store/appStore'
import {
  CATALOGUE_SIZE,
  CATEGORIES,
  TOP_N,
  searchCatalogue,
  snapshotDate,
} from '../services/api'

class ProductCardErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false }
  }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidCatch(error) {
    console.warn('[ProductCard] render error caught by boundary:', error?.message)
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="card p-5 flex flex-col items-center justify-center gap-2 min-h-[260px] text-slate-500">
          <AlertCircle size={24} className="text-slate-600" />
          <p className="text-xs text-center">Product unavailable</p>
        </div>
      )
    }
    return this.props.children
  }
}

const PAGE_VARIANTS = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.4 } },
}

function HeroSection() {
  return (
    <div className="text-center mb-8">
      <motion.div
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.1 }}
      >
        <span className="badge bg-cyan-400/10 text-cyan-600 dark:text-cyan-400 border border-cyan-400/20 text-xs mb-4">
          Explainable recommendation demo
        </span>
      </motion.div>

      <motion.h1
        className="text-4xl sm:text-5xl lg:text-6xl font-bold text-slate-900 dark:text-slate-100 mb-4 leading-tight"
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.15 }}
      >
        AI That{' '}
        <span className="text-transparent bg-clip-text bg-gradient-to-r from-cyan-500 to-blue-500 dark:from-cyan-400 dark:to-blue-400">
          Explains Itself
        </span>
      </motion.h1>

      <motion.p
        className="text-slate-600 dark:text-slate-400 text-lg max-w-2xl mx-auto leading-relaxed"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.25 }}
      >
        XGBoost recommendations with exact SHAP explanations and GPT-4o-mini
        summaries. Every recommendation shows{' '}
        <span className="text-slate-800 dark:text-slate-300">exactly why</span> it was made.
      </motion.p>
    </div>
  )
}

function StaticDemoNote() {
  return (
    <motion.p
      className="flex items-start sm:items-center justify-center gap-2 max-w-2xl mx-auto mb-8 px-4 py-2.5
                 rounded-xl border border-slate-200 dark:border-slate-700/60
                 bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-600 dark:text-slate-400 text-left sm:text-center"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.4, delay: 0.3 }}
    >
      <Info size={14} className="flex-shrink-0 mt-0.5 sm:mt-0 text-cyan-500 dark:text-cyan-400" />
      <span>
        <span className="font-semibold text-slate-700 dark:text-slate-300">Static demo</span>
        {' '}— a frozen snapshot of the trained model&apos;s real output, generated offline
        on {snapshotDate}. No live API, database or LLM calls are made.
      </span>
    </motion.p>
  )
}

function UserSelector({ currentUser, onSelect }) {
  return (
    <motion.div
      className="flex flex-wrap justify-center gap-3 mb-8"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.3 }}
    >
      {DEMO_USERS.map((user) => (
        <button
          key={user.id}
          onClick={() => onSelect(user)}
          aria-pressed={currentUser?.id === user.id}
          className={clsx(
            'flex items-center gap-2 px-5 py-2.5 rounded-full border text-sm font-medium transition-all duration-200',
            currentUser?.id === user.id
              ? 'bg-cyan-400/15 border-cyan-400/60 text-cyan-600 dark:text-cyan-400 shadow-glow'
              : 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-400 dark:hover:border-slate-500 hover:text-slate-900 dark:hover:text-slate-100'
          )}
        >
          <span>{user.emoji}</span>
          {user.name}
        </button>
      ))}
    </motion.div>
  )
}

function CatalogueSearch({ query, onQuery, category, onCategory }) {
  return (
    <div className="mb-8 flex flex-col items-center gap-3">
      <label className="relative w-full max-w-xl">
        <span className="sr-only">Search the catalogue</span>
        <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
        <input
          type="search"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          placeholder={`Search ${CATALOGUE_SIZE} products — try "headphones"`}
          className="w-full pl-10 pr-10 py-2.5 rounded-xl text-sm
                     bg-slate-50 dark:bg-slate-800/60
                     border border-slate-200 dark:border-slate-700
                     text-slate-900 dark:text-slate-100
                     placeholder-slate-400 dark:placeholder-slate-500
                     focus:outline-none focus:ring-2 focus:ring-cyan-400/40
                     [&::-webkit-search-cancel-button]:hidden"
        />
        {query && (
          <button
            type="button"
            onClick={() => onQuery('')}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400
                       hover:text-slate-700 dark:hover:text-slate-200"
            aria-label="Clear search"
          >
            <X size={14} />
          </button>
        )}
      </label>
      <div className="flex flex-wrap justify-center gap-2" role="group" aria-label="Filter by category">
        {[null, ...CATEGORIES].map((cat) => (
          <button
            key={cat ?? 'all'}
            type="button"
            onClick={() => onCategory(cat)}
            aria-pressed={category === cat}
            className={clsx(
              'px-3 py-1 rounded-full border text-xs font-medium transition-colors',
              category === cat
                ? 'bg-cyan-400/15 border-cyan-400/50 text-cyan-600 dark:text-cyan-400'
                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:border-slate-400 dark:hover:border-slate-500'
            )}
          >
            {cat ?? 'All'}
          </button>
        ))}
      </div>
    </div>
  )
}

function CardGrid({ items, onExplain }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
      <AnimatePresence mode="popLayout">
        {items.map((rec, i) => (
          <motion.div
            key={rec.recommendation_id}
            className="h-full"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ delay: Math.min(i, 10) * 0.05 }}
          >
            <ProductCardErrorBoundary>
              <ProductCard recommendation={rec} onExplain={onExplain} />
            </ProductCardErrorBoundary>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}

function RecommendationGrid({ user, onExplain }) {
  const { data, isLoading, isError, error } = useRecommendations(user?.id, TOP_N)

  if (isError) {
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-4 text-slate-600 dark:text-slate-400">
        <AlertCircle size={36} className="text-red-400" />
        <p className="text-base font-medium text-slate-700 dark:text-slate-300">Could not load recommendations</p>
        <p className="text-sm text-slate-600 dark:text-slate-500 max-w-md text-center">{error?.message}</p>
      </div>
    )
  }

  const recommendations = data?.recommendations || []

  return (
    <>
      <div className="mb-5">
        <h2 className="text-slate-900 dark:text-slate-100 font-semibold text-lg">Recommended for you</h2>
        <p className="text-slate-600 dark:text-slate-400 text-xs mt-0.5">
          Top {TOP_N} of {CATALOGUE_SIZE} products for the {user?.name} profile
        </p>
        <p className="text-slate-600 dark:text-slate-500 text-xs mt-0.5">
          📸 Snapshot of real model output · generated {snapshotDate}
        </p>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
          {Array.from({ length: TOP_N }).map((_, i) => <SkeletonCard key={`skel-${i}`} />)}
        </div>
      ) : (
        <CardGrid items={recommendations} onExplain={onExplain} />
      )}
    </>
  )
}

function SearchResults({ user, query, category, onExplain }) {
  const results = useMemo(
    () => searchCatalogue(user?.id, query, category),
    [user?.id, query, category]
  )
  const label = [query.trim() && `“${query.trim()}”`, category].filter(Boolean).join(' in ')

  return (
    <>
      <div className="mb-5">
        <h2 className="text-slate-900 dark:text-slate-100 font-semibold text-lg">
          {results.length} catalogue {results.length === 1 ? 'match' : 'matches'}
          {label && <span className="text-slate-500 dark:text-slate-400 font-normal"> for {label}</span>}
        </h2>
        <p className="text-slate-600 dark:text-slate-400 text-xs mt-0.5">
          Ordered by the model&apos;s ranking for {user?.name} · top-{TOP_N} picks show their match %,
          other products show their rank out of {CATALOGUE_SIZE}
        </p>
      </div>
      {results.length ? (
        <CardGrid items={results} onExplain={onExplain} />
      ) : (
        <div className="text-center py-16 text-slate-500">
          <p className="text-4xl mb-3">🔍</p>
          <p className="font-medium text-slate-600 dark:text-slate-400">No products match</p>
          <p className="text-sm mt-1">The demo catalogue has {CATALOGUE_SIZE} products across {CATEGORIES.join(', ')}.</p>
        </div>
      )}
    </>
  )
}

export default function Home() {
  const currentUser = useAppStore((s) => s.currentUser)
  const setCurrentUser = useAppStore((s) => s.setCurrentUser)
  const setOpenExplanationId = useAppStore((s) => s.setOpenExplanationId)
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState(null)
  const searching = query.trim().length > 0 || category !== null

  return (
    <motion.div
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12"
      variants={PAGE_VARIANTS}
      initial="hidden"
      animate="visible"
    >
      <HeroSection />
      <StaticDemoNote />
      <UserSelector currentUser={currentUser} onSelect={setCurrentUser} />
      <CatalogueSearch
        query={query}
        onQuery={setQuery}
        category={category}
        onCategory={setCategory}
      />
      {searching ? (
        <SearchResults
          user={currentUser}
          query={query}
          category={category}
          onExplain={setOpenExplanationId}
        />
      ) : (
        <RecommendationGrid user={currentUser} onExplain={setOpenExplanationId} />
      )}
      <ExplanationPanel />
    </motion.div>
  )
}
