import { useSearchParams } from 'react-router-dom';

/**
 * Initial table filters from the URL (dashboard drill-downs). `filter=<shorthand>` maps through `shorthand`;
 * any other param whose name equals a filter id is taken as that filter's value.
 */
export function useUrlFilters(ids: string[], shorthand: Record<string, Record<string, string>> = {}) {
  const [params] = useSearchParams();
  const initial: Record<string, string> = { ...(shorthand[params.get('filter') ?? ''] ?? {}) };
  for (const id of ids) {
    const v = params.get(id);
    if (v) initial[id] = v;
  }
  return { initial, key: params.toString() };
}
