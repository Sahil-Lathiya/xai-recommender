import { motion } from 'framer-motion'
import { Star, Zap } from 'lucide-react'
import { clsx } from 'clsx'

const CATEGORY_COLORS = {
  Electronics: 'bg-cyan-400/15 text-cyan-600 dark:text-cyan-400 border-cyan-400/30',
  Books:       'bg-violet-400/15 text-violet-600 dark:text-violet-400 border-violet-400/30',
  Clothing:    'bg-pink-400/15 text-pink-600 dark:text-pink-400 border-pink-400/30',
  Home:        'bg-amber-400/15 text-amber-600 dark:text-amber-400 border-amber-400/30',
}

function StarRating({ rating }) {
  return (
    <div className="flex items-center gap-0.5" aria-label={`Rated ${rating.toFixed(1)} out of 5`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          size={13}
          className={
            star <= Math.round(rating)
              ? 'text-amber-400 fill-amber-400'
              : 'text-slate-600'
          }
        />
      ))}
      <span className="text-slate-600 dark:text-slate-400 text-xs ml-1">{rating.toFixed(1)}</span>
    </div>
  )
}

function ConfidencePill({ score }) {
  // Dark backing keeps the pill legible on bright product photos.
  const color =
    score >= 80
      ? 'bg-slate-900/75 text-cyan-300 border-cyan-400/40'
      : score >= 60
      ? 'bg-slate-900/75 text-amber-300 border-amber-400/40'
      : 'bg-slate-900/75 text-slate-300 border-slate-500/40'

  return (
    <span className={clsx('badge border text-xs font-semibold backdrop-blur-sm', color)}>
      {score}% match
    </span>
  )
}

function RankPill({ rank, total }) {
  return (
    <span
      className="badge border text-xs font-semibold backdrop-blur-sm bg-slate-900/60 text-slate-200 border-slate-500/40"
      title={`Position ${rank} of ${total} in this persona's model ranking`}
    >
      #{rank} of {total}
    </span>
  )
}

export default function ProductCard({ recommendation, onExplain }) {
  const { product, confidence_score, top_reason, recommendation_id, rank, total_ranked, in_top_n } =
    recommendation

  const categoryColor =
    CATEGORY_COLORS[product.category] ||
    'bg-slate-600/20 text-slate-400 border-slate-600/30'

  const amazonUrl = product.amazon_url || null

  return (
    <motion.div
      className="card p-5 flex flex-col gap-3 cursor-default h-full"
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -4, boxShadow: '0 8px 32px -4px rgba(0,180,216,0.15)' }}
      transition={{ duration: 0.25 }}
    >
      {/* Product image */}
      <div className="relative w-full h-44 overflow-hidden rounded-lg bg-slate-200 dark:bg-slate-700">
        <img
          src={product.image_url || '/placeholder-product.svg'}
          alt={product.name}
          className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
          loading="lazy"
          onError={(e) => {
            e.target.onerror = null
            e.target.src = '/placeholder-product.svg'
          }}
        />
        <div className="absolute top-2 right-2">
          {in_top_n && confidence_score != null
            ? <ConfidencePill score={confidence_score} />
            : <RankPill rank={rank} total={total_ranked} />}
        </div>
      </div>

      {/* Category + price */}
      <div className="flex items-center justify-between">
        <span className={clsx('badge border text-xs', categoryColor)}>
          {product.category}
        </span>
        <span className="text-slate-900 dark:text-slate-100 font-bold text-lg">
          £{product.price != null ? product.price.toFixed(2) : 'N/A'}
        </span>
      </div>

      {/* Product name */}
      <p className="text-slate-900 dark:text-slate-100 font-semibold text-sm leading-snug line-clamp-2">
        {product.name}
      </p>

      {/* Rating + review count */}
      <div className="flex items-center justify-between">
        <StarRating rating={product.rating} />
        <span className="text-slate-600 dark:text-slate-500 text-xs">
          {product.review_count?.toLocaleString()} reviews
        </span>
      </div>

      {/* Top reason teaser */}
      {top_reason && (
        <p className="text-slate-600 dark:text-slate-400 text-xs leading-relaxed line-clamp-2 border-l-2 border-cyan-500/40 dark:border-cyan-400/40 pl-2">
          {top_reason}
        </p>
      )}

      {/* Action row */}
      <div className="mt-auto flex flex-col gap-2">
        <motion.button
          onClick={() => onExplain(recommendation_id)}
          className="flex items-center justify-center gap-2 w-full py-2 rounded-lg
                     bg-cyan-400/10 border border-cyan-400/30 text-cyan-600 dark:text-cyan-400 text-sm font-medium
                     hover:bg-cyan-400/20 hover:border-cyan-400/60 transition-colors duration-200"
          whileTap={{ scale: 0.97 }}
        >
          <Zap size={14} />
          {in_top_n ? 'Why Recommended?' : 'Why this rank?'}
        </motion.button>

        {amazonUrl && (
          <a
            href={amazonUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-1.5 w-full py-2 rounded-lg
                       text-sm font-semibold text-white transition-opacity hover:opacity-90"
            style={{ backgroundColor: '#FF9900' }}
          >
            Buy on Amazon ↗
          </a>
        )}
      </div>
    </motion.div>
  )
}
