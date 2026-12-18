import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  apiGenerateReport,
  apiGetReportDashboard,
  apiGetReportQueue,
  apiGetReportRequest,
  apiGetReportSnapshot,
  apiGetReportSnapshots,
  type ReportGeneratePayload,
  type ReportRequestRecord,
} from '../../lib/api';

const isPending = (request?: ReportRequestRecord | null) =>
  request?.status === 'queued' || request?.status === 'processing';

export function useReportDashboard(enabled: boolean) {
  return useQuery({
    queryKey: ['reports-dashboard'],
    queryFn: apiGetReportDashboard,
    enabled,
    staleTime: 45_000,
  });
}

export function useReportQueue(enabled: boolean) {
  return useQuery({
    queryKey: ['reports-queue'],
    queryFn: apiGetReportQueue,
    enabled,
    // Poll quickly only while something is being prepared.
    refetchInterval: (query) =>
      enabled ? ((query.state.data ?? []).some(isPending) ? 4_000 : 30_000) : false,
  });
}

/** Follows one request until it has a snapshot or has failed. */
export function useReportRequest(uuid: string | null) {
  const queryClient = useQueryClient();

  return useQuery({
    queryKey: ['reports-request', uuid],
    queryFn: async () => {
      const request = await apiGetReportRequest(uuid ?? '');

      if (!isPending(request)) {
        void queryClient.invalidateQueries({ queryKey: ['reports-dashboard'] });
        void queryClient.invalidateQueries({ queryKey: ['reports-queue'] });
      }

      return request;
    },
    enabled: Boolean(uuid),
    refetchInterval: (query) => (isPending(query.state.data) ? 2_500 : false),
  });
}

export function useReportSnapshot(uuid: string | null) {
  return useQuery({
    queryKey: ['reports-snapshot', uuid],
    queryFn: () => apiGetReportSnapshot(uuid ?? ''),
    enabled: Boolean(uuid),
    // A snapshot never changes, so what was fetched once stays true.
    staleTime: Infinity,
  });
}

/** Every version generated with the same parameters, newest first. */
export function useReportSnapshotHistory(parametersHash: string | null) {
  return useQuery({
    queryKey: ['reports-snapshot-history', parametersHash],
    queryFn: () => apiGetReportSnapshots({ parameters_hash: parametersHash ?? '', per_page: 20 }),
    enabled: Boolean(parametersHash),
  });
}

export function useGenerateReport() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: ReportGeneratePayload) => apiGenerateReport(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['reports-dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['reports-queue'] });
      void queryClient.invalidateQueries({ queryKey: ['reports-snapshot-history'] });
    },
  });
}
