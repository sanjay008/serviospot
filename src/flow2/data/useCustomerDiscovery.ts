import { useIsFocused } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { emptyHomeFilter, homeFilterIsActive, homeFilterSearchBody, loadHomeFilter, saveHomeFilter, type HomeFilter } from '@/flow2/data/homeFilters';
import { useApp as useSession } from '@/state/store';

export function useCustomerDiscovery() {
  const focused = useIsFocused();
  const { session } = useSession();
  const [query, setQuery] = useState('');
  const [savedFilter, setSavedFilter] = useState<HomeFilter>(emptyHomeFilter);
  const [filterOpen, setFilterOpen] = useState(false);
  const filtersActive = homeFilterIsActive(savedFilter);
  const hasActiveFilters = Boolean(query.trim()) || filtersActive;
  const filters = homeFilterSearchBody(savedFilter, query, session.signedIn && session.mode === 'customer');

  const refreshFilters = useCallback(() => {
    void loadHomeFilter().then(setSavedFilter);
  }, []);

  useEffect(() => {
    if (focused) refreshFilters();
  }, [focused, refreshFilters]);

  const clearFilters = () => {
    setQuery('');
    setSavedFilter(emptyHomeFilter());
    void saveHomeFilter(emptyHomeFilter());
  };

  return {
    focused,
    query,
    setQuery,
    savedFilter,
    setSavedFilter,
    filterOpen,
    setFilterOpen,
    filtersActive,
    hasActiveFilters,
    filters,
    refreshFilters,
    clearFilters,
  };
}
