import { QueryClient } from '@tanstack/react-query';
import { ApiRequestError } from './api';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      retry: (failureCount, error) => {
        if (error instanceof ApiRequestError && [401, 403, 404, 422, 429].includes(error.status)) {
          return false;
        }

        return failureCount < 1;
      },
    },
  },
});
