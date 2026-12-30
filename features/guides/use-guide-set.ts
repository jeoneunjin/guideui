'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getGuideSet, renameGuideSet } from './guide-set'

export function guideSetQueryKey() {
  return ['guide-set'] as const
}

export function useGuideSet(enabled = true) {
  return useQuery({ queryKey: guideSetQueryKey(), queryFn: getGuideSet, enabled })
}

export function useRenameGuideSet() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: renameGuideSet,
    onSuccess: (data) => {
      queryClient.setQueryData(guideSetQueryKey(), data)
    },
  })
}
