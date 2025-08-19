import * as React from 'react';
import { EnhancedInput } from '../EnhancedInput';
import { EnhancedButton } from '../EnhancedButton';
import { cn } from '../../lib/utils';
import type { 
  ShortcutConfig, 
  ShortcutFilter, 
  ShortcutSearchResult,
  ShortcutCategory 
} from './types';
import { 
  filterShortcuts, 
  searchShortcuts, 
  DEFAULT_CATEGORIES 
} from './utils';

interface ShortcutSearchProps {
  shortcuts: ShortcutConfig[];
  onFilterChange: (filteredShortcuts: ShortcutConfig[]) => void;
  onSearchResults?: (results: ShortcutSearchResult[]) => void;
  categories?: ShortcutCategory[];
  className?: string;
}

interface FilterChipProps {
  label: string;
  active: boolean;
  count?: number;
  color?: string;
  onToggle: () => void;
  onRemove?: () => void;
  className?: string;
}

const FilterChip: React.FC<FilterChipProps> = ({
  label,
  active,
  count,
  color = 'blue',
  onToggle,
  onRemove,
  className
}) => {
  return (
    <button
      className={cn(
        'inline-flex items-center gap-2 px-3 py-1.5 text-sm rounded-full transition-all',
        'border backdrop-blur-sm hover:scale-105 active:scale-95',
        {
          [`glass-bg border-${color}-400/50 bg-${color}-500/20 text-${color}-300`]: active,
          'glass-bg-subtle border-white/20 text-white/70 hover:border-white/30': !active,
        },
        className
      )}
      onClick={onToggle}
      aria-pressed={active}
    >
      <span>{label}</span>
      {count !== undefined && (
        <span className={cn(
          'px-1.5 py-0.5 text-xs rounded-full font-medium',
          {
            [`bg-${color}-400/30 text-${color}-200`]: active,
            'bg-white/10 text-white/60': !active,
          }
        )}>
          {count}
        </span>
      )}
      {active && onRemove && (
        <button
          className="ml-1 p-0.5 hover:bg-white/20 rounded-full"
          onClick={(e) => {
            e.stopPropagation();
            onRemove();
          }}
          aria-label={`Remove ${label} filter`}
        >
          <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      )}
    </button>
  );
};

const SearchResults: React.FC<{
  results: ShortcutSearchResult[];
  searchQuery: string;
  onResultSelect?: (shortcut: ShortcutConfig) => void;
  className?: string;
}> = ({ results, searchQuery, onResultSelect, className }) => {
  if (!searchQuery || results.length === 0) {
    return null;
  }
  
  return (
    <div className={cn(
      'absolute top-full left-0 right-0 z-50 mt-2 max-h-64 overflow-y-auto',
      'glass-bg border border-white/20 rounded-lg shadow-xl',
      className
    )}>
      <div className="p-2">
        <div className="text-xs text-white/60 px-2 py-1 border-b border-white/10 mb-2">
          {results.length} result{results.length !== 1 ? 's' : ''} for "{searchQuery}"
        </div>
        
        <div className="space-y-1">
          {results.slice(0, 10).map((result, index) => (
            <button
              key={`${result.shortcut.action}-${index}`}
              className={cn(
                'w-full text-left p-2 rounded hover:bg-white/5 transition-colors',
                'focus:outline-none focus:bg-white/10'
              )}
              onClick={() => onResultSelect?.(result.shortcut)}
            >
              <div className="flex items-center justify-between">
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium text-white/90 truncate">
                    {result.shortcut.displayName}
                  </div>
                  <div className="text-xs text-white/60 truncate mt-0.5">
                    {result.shortcut.description}
                  </div>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-xs px-1.5 py-0.5 bg-white/10 rounded text-white/70">
                      {result.shortcut.category.displayName}
                    </span>
                    {result.matchedFields.length > 0 && (
                      <span className="text-xs text-blue-400">
                        Matched: {result.matchedFields.join(', ')}
                      </span>
                    )}
                  </div>
                </div>
                <div className="ml-3 flex-shrink-0">
                  <kbd className="px-2 py-1 text-xs font-mono glass-bg-strong border border-white/20 rounded">
                    {result.shortcut.accelerator}
                  </kbd>
                </div>
              </div>
            </button>
          ))}
        </div>
        
        {results.length > 10 && (
          <div className="text-xs text-white/50 text-center py-2 border-t border-white/10 mt-2">
            Showing first 10 results
          </div>
        )}
      </div>
    </div>
  );
};

export const ShortcutSearch: React.FC<ShortcutSearchProps> = ({
  shortcuts,
  onFilterChange,
  onSearchResults,
  categories = DEFAULT_CATEGORIES,
  className
}) => {
  const [searchQuery, setSearchQuery] = React.useState('');
  const [activeFilters, setActiveFilters] = React.useState<ShortcutFilter>({});
  const [showFilters, setShowFilters] = React.useState(false);
  const [searchResults, setSearchResults] = React.useState<ShortcutSearchResult[]>([]);
  const [showResults, setShowResults] = React.useState(false);
  
  const searchInputRef = React.useRef<HTMLInputElement>(null);
  
  // Calculate filter counts
  const filterCounts = React.useMemo(() => {
    const counts = {
      categories: {} as Record<string, number>,
      hasConflict: 0,
      isCustom: 0,
      isDefault: 0,
      modifiers: {} as Record<string, number>
    };
    
    shortcuts.forEach(shortcut => {
      // Categories
      counts.categories[shortcut.category.id] = (counts.categories[shortcut.category.id] || 0) + 1;
      
      // Conflict status
      if (shortcut.conflict) counts.hasConflict++;
      
      // Custom/default status
      if (shortcut.isCustom) counts.isCustom++;
      if (shortcut.isDefault) counts.isDefault++;
      
      // Modifiers
      const modifiers = shortcut.accelerator.split('+').slice(0, -1);
      modifiers.forEach(mod => {
        const normalizedMod = mod.trim();
        counts.modifiers[normalizedMod] = (counts.modifiers[normalizedMod] || 0) + 1;
      });
    });
    
    return counts;
  }, [shortcuts]);
  
  // Apply search and filters
  const filteredResults = React.useMemo(() => {
    let results = shortcuts;
    
    // Apply filters first
    if (Object.keys(activeFilters).length > 0) {
      results = filterShortcuts(shortcuts, activeFilters);
    }
    
    // Then apply search
    if (searchQuery.trim()) {
      const searchResults = searchShortcuts(results, searchQuery);
      setSearchResults(searchResults);
      onSearchResults?.(searchResults);
      return searchResults.map(r => r.shortcut);
    } else {
      setSearchResults([]);
      onSearchResults?.([]);
      return results;
    }
  }, [shortcuts, activeFilters, searchQuery, onSearchResults]);
  
  // Update parent component
  React.useEffect(() => {
    onFilterChange(filteredResults);
  }, [filteredResults, onFilterChange]);
  
  // Handle search input
  const handleSearchChange = React.useCallback((value: string) => {
    setSearchQuery(value);
    setShowResults(value.trim().length > 0);
  }, []);
  
  // Handle filter changes
  const toggleFilter = React.useCallback(<K extends keyof ShortcutFilter>(
    key: K,
    value: ShortcutFilter[K]
  ) => {
    setActiveFilters(prev => {
      const current = prev[key];
      if (current === value) {
        const next = { ...prev };
        delete next[key];
        return next;
      } else {
        return { ...prev, [key]: value };
      }
    });
  }, []);
  
  const removeFilter = React.useCallback(<K extends keyof ShortcutFilter>(key: K) => {
    setActiveFilters(prev => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, []);
  
  const clearAllFilters = React.useCallback(() => {
    setActiveFilters({});
    setSearchQuery('');
    setShowResults(false);
  }, []);
  
  // Handle result selection
  const handleResultSelect = React.useCallback((shortcut: ShortcutConfig) => {
    setShowResults(false);
    setSearchQuery(shortcut.displayName);
    searchInputRef.current?.blur();
  }, []);
  
  // Handle clicks outside to close results
  React.useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Element;
      if (!target.closest('.search-container')) {
        setShowResults(false);
      }
    };
    
    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, []);
  
  const hasActiveFilters = Object.keys(activeFilters).length > 0;
  const totalResults = filteredResults.length;
  
  return (
    <div className={cn('space-y-4', className)}>
      {/* Search input */}
      <div className="relative search-container">
        <EnhancedInput
          ref={searchInputRef}
          value={searchQuery}
          onChange={handleSearchChange}
          placeholder="Search shortcuts..."
          className="pr-20"
          leftIcon={
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          }
          rightIcon={
            <div className="flex items-center gap-1">
              {searchQuery && (
                <EnhancedButton
                  variant="glass-ghost"
                  size="xs"
                  onClick={() => handleSearchChange('')}
                  aria-label="Clear search"
                >
                  <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </EnhancedButton>
              )}
              <EnhancedButton
                variant="glass-ghost"
                size="xs"
                onClick={() => setShowFilters(!showFilters)}
                className={cn({ 'text-blue-400': hasActiveFilters })}
                aria-label="Toggle filters"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 100 4m0-4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 100 4m0-4v2m0-6V4" />
                </svg>
              </EnhancedButton>
            </div>
          }
          onFocus={() => {
            if (searchQuery.trim()) {
              setShowResults(true);
            }
          }}
        />
        
        {/* Search results dropdown */}
        {showResults && (
          <SearchResults
            results={searchResults}
            searchQuery={searchQuery}
            onResultSelect={handleResultSelect}
          />
        )}
      </div>
      
      {/* Results summary */}
      <div className="flex items-center justify-between text-sm">
        <div className="text-white/70">
          {searchQuery ? (
            <>Showing {totalResults} result{totalResults !== 1 ? 's' : ''} for "{searchQuery}"</>
          ) : (
            <>Showing {totalResults} shortcut{totalResults !== 1 ? 's' : ''}</>
          )}
          {hasActiveFilters && (
            <span className="ml-2 text-blue-400">
              ({Object.keys(activeFilters).length} filter{Object.keys(activeFilters).length !== 1 ? 's' : ''} active)
            </span>
          )}
        </div>
        
        {(searchQuery || hasActiveFilters) && (
          <EnhancedButton
            variant="glass-ghost"
            size="xs"
            onClick={clearAllFilters}
          >
            Clear all
          </EnhancedButton>
        )}
      </div>
      
      {/* Active filters */}
      {hasActiveFilters && (
        <div className="flex flex-wrap gap-2">
          {activeFilters.category && (
            <FilterChip
              label={categories.find(c => c.id === activeFilters.category)?.displayName || activeFilters.category}
              active={true}
              color="blue"
              onToggle={() => removeFilter('category')}
              onRemove={() => removeFilter('category')}
            />
          )}
          
          {activeFilters.hasConflict !== undefined && (
            <FilterChip
              label={activeFilters.hasConflict ? 'Has Conflicts' : 'No Conflicts'}
              active={true}
              color="red"
              onToggle={() => removeFilter('hasConflict')}
              onRemove={() => removeFilter('hasConflict')}
            />
          )}
          
          {activeFilters.isCustom !== undefined && (
            <FilterChip
              label={activeFilters.isCustom ? 'Custom' : 'Built-in'}
              active={true}
              color="purple"
              onToggle={() => removeFilter('isCustom')}
              onRemove={() => removeFilter('isCustom')}
            />
          )}
        </div>
      )}
      
      {/* Filter panel */}
      {showFilters && (
        <div className="glass-bg border border-white/20 rounded-lg p-4 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white/90">Filters</h3>
            {hasActiveFilters && (
              <EnhancedButton
                variant="glass-ghost"
                size="xs"
                onClick={clearAllFilters}
              >
                Clear all
              </EnhancedButton>
            )}
          </div>
          
          {/* Categories */}
          <div>
            <h4 className="text-xs font-medium text-white/80 mb-2">Categories</h4>
            <div className="flex flex-wrap gap-2">
              {categories.map(category => (
                <FilterChip
                  key={category.id}
                  label={category.displayName}
                  active={activeFilters.category === category.id}
                  count={filterCounts.categories[category.id] || 0}
                  color={category.color}
                  onToggle={() => toggleFilter('category', category.id)}
                />
              ))}
            </div>
          </div>
          
          {/* Conflict status */}
          <div>
            <h4 className="text-xs font-medium text-white/80 mb-2">Conflict Status</h4>
            <div className="flex flex-wrap gap-2">
              <FilterChip
                label="Has Conflicts"
                active={activeFilters.hasConflict === true}
                count={filterCounts.hasConflict}
                color="red"
                onToggle={() => toggleFilter('hasConflict', true)}
              />
              <FilterChip
                label="No Conflicts"
                active={activeFilters.hasConflict === false}
                count={shortcuts.length - filterCounts.hasConflict}
                color="green"
                onToggle={() => toggleFilter('hasConflict', false)}
              />
            </div>
          </div>
          
          {/* Shortcut type */}
          <div>
            <h4 className="text-xs font-medium text-white/80 mb-2">Shortcut Type</h4>
            <div className="flex flex-wrap gap-2">
              <FilterChip
                label="Custom"
                active={activeFilters.isCustom === true}
                count={filterCounts.isCustom}
                color="purple"
                onToggle={() => toggleFilter('isCustom', true)}
              />
              <FilterChip
                label="Default"
                active={activeFilters.isDefault === true}
                count={filterCounts.isDefault}
                color="blue"
                onToggle={() => toggleFilter('isDefault', true)}
              />
            </div>
          </div>
          
          {/* Common modifiers */}
          {Object.keys(filterCounts.modifiers).length > 0 && (
            <div>
              <h4 className="text-xs font-medium text-white/80 mb-2">Modifiers</h4>
              <div className="flex flex-wrap gap-2">
                {Object.entries(filterCounts.modifiers)
                  .sort(([, a], [, b]) => b - a)
                  .slice(0, 5)
                  .map(([modifier, count]) => (
                    <FilterChip
                      key={modifier}
                      label={modifier}
                      active={activeFilters.modifiers?.includes(modifier) || false}
                      count={count}
                      color="yellow"
                      onToggle={() => {
                        const current = activeFilters.modifiers || [];
                        const updated = current.includes(modifier)
                          ? current.filter(m => m !== modifier)
                          : [...current, modifier];
                        toggleFilter('modifiers', updated.length > 0 ? updated : undefined);
                      }}
                    />
                  ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default ShortcutSearch;