import { useQuery } from '@tanstack/react-query'
import { getRecommendations } from '../services/api'

export function useRecommendations(userId, limit = 5) {
  return useQuery({
    queryKey: ['recommendations', userId, limit],
    queryFn: () => getRecommendations(userId, limit),
    staleTime: Infinity,
    enabled: !!userId,
    retry: false,
  })
}
