import { useQuery } from '@tanstack/react-query'
import { getExplanation } from '../services/api'

export function useExplanation(recommendationId) {
  return useQuery({
    queryKey: ['explanation', recommendationId],
    queryFn: () => getExplanation(recommendationId),
    staleTime: Infinity,
    enabled: !!recommendationId,
    retry: false,
  })
}
