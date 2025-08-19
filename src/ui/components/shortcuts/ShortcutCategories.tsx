import * as React from 'react';
import { EnhancedButton } from '../EnhancedButton';
import { cn } from '../../lib/utils';
import type { ShortcutConfig, ShortcutCategory } from './types';
import { DEFAULT_CATEGORIES } from './utils';

interface ShortcutCategoriesProps {
  shortcuts: ShortcutConfig[];
  categories?: ShortcutCategory[];
  selectedCategory?: string | null;
  onCategorySelect?: (categoryId: string | null) => void;
  showCounts?: boolean;
  orientation?: 'horizontal' | 'vertical';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

interface CategoryCardProps {
  category: ShortcutCategory;
  shortcuts: ShortcutConfig[];
  isSelected?: boolean;
  isExpanded?: boolean;
  showCount?: boolean;
  size?: 'sm' | 'md' | 'lg';
  onClick?: () => void;
  onToggleExpanded?: () => void;
  className?: string;
}

const CategoryCard: React.FC<CategoryCardProps> = ({
  category,
  shortcuts,
  isSelected = false,
  isExpanded = false,
  showCount = true,
  size = 'md',
  onClick,
  onToggleExpanded,
  className
}) => {
  const categoryShortcuts = shortcuts.filter(s => s.category.id === category.id);
  const conflictCount = categoryShortcuts.filter(s => s.conflict).length;
  const customCount = categoryShortcuts.filter(s => s.isCustom).length;
  
  const sizeClasses = {
    sm: 'p-3 text-sm',
    md: 'p-4 text-base',
    lg: 'p-5 text-lg'
  };
  
  const iconSizes = {
    sm: 'text-lg',
    md: 'text-xl',
    lg: 'text-2xl'
  };
  
  return (
    <div className={cn(
      'glass-bg border rounded-lg transition-all cursor-pointer',
      'hover:scale-105 active:scale-95 hover:border-white/30',
      {
        'border-blue-400/50 bg-blue-500/10 shadow-blue-glow': isSelected,
        'border-white/20': !isSelected,
      },
      sizeClasses[size],
      className
    )}
    onClick={onClick}
    role="button"
    tabIndex={0}
    onKeyDown={(e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onClick?.();
      }
    }}
    aria-pressed={isSelected}
    >
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-3">
          <span className={cn(iconSizes[size])} role="img" aria-label={category.name}>
            {category.icon}
          </span>
          <div>
            <h3 className="font-semibold text-white/90 leading-tight">
              {category.displayName}
            </h3>
            {showCount && (
              <div className="flex items-center gap-2 mt-1">
                <span className="text-xs px-1.5 py-0.5 glass-bg-strong border border-white/20 rounded text-white/70">
                  {categoryShortcuts.length} shortcut{categoryShortcuts.length !== 1 ? 's' : ''}
                </span>
                {conflictCount > 0 && (
                  <span className="text-xs px-1.5 py-0.5 border border-red-400/40 bg-red-500/20 rounded text-red-300">
                    {conflictCount} conflict{conflictCount !== 1 ? 's' : ''}
                  </span>
                )}
                {customCount > 0 && (
                  <span className="text-xs px-1.5 py-0.5 border border-purple-400/40 bg-purple-500/20 rounded text-purple-300">
                    {customCount} custom
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
        
        {onToggleExpanded && (
          <EnhancedButton
            variant="glass-ghost"
            size="xs"
            onClick={(e) => {
              e.stopPropagation();
              onToggleExpanded();
            }}
            className="opacity-60 hover:opacity-100"
          >
            <svg 
              className={cn('w-4 h-4 transition-transform', {
                'rotate-180': isExpanded
              })} 
              fill="none" 
              stroke="currentColor" 
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
          </EnhancedButton>
        )}
      </div>
      
      <p className="text-white/60 text-sm leading-relaxed">
        {category.description}
      </p>
      
      {/* Expanded shortcuts list */}
      {isExpanded && categoryShortcuts.length > 0 && (
        <div className="mt-4 pt-4 border-t border-white/10 space-y-2">
          {categoryShortcuts.slice(0, 5).map((shortcut, index) => (
            <div key={shortcut.action} className="flex items-center justify-between">
              <div className="flex-1 min-w-0">
                <div className="text-sm text-white/80 truncate">{shortcut.displayName}</div>
                {shortcut.conflict && (
                  <div className="text-xs text-red-400">Has conflict</div>
                )}
              </div>
              <kbd className="ml-2 px-1.5 py-0.5 text-xs font-mono glass-bg-strong border border-white/20 rounded flex-shrink-0">
                {shortcut.accelerator}
              </kbd>
            </div>
          ))}
          {categoryShortcuts.length > 5 && (
            <div className="text-xs text-white/50 text-center py-1">
              +{categoryShortcuts.length - 5} more shortcuts
            </div>
          )}
        </div>
      )}
    </div>
  );
};

const CategoryList: React.FC<{
  categories: ShortcutCategory[];
  shortcuts: ShortcutConfig[];
  selectedCategory?: string | null;
  onCategorySelect?: (categoryId: string | null) => void;
  showCounts?: boolean;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}> = ({
  categories,
  shortcuts,
  selectedCategory,
  onCategorySelect,
  showCounts = true,
  size = 'md',
  className
}) => {
  const [expandedCategories, setExpandedCategories] = React.useState<Set<string>>(new Set());
  
  const toggleExpanded = React.useCallback((categoryId: string) => {
    setExpandedCategories(prev => {
      const next = new Set(prev);
      if (next.has(categoryId)) {
        next.delete(categoryId);
      } else {
        next.add(categoryId);
      }
      return next;
    });
  }, []);
  
  // Sort categories by shortcut count
  const sortedCategories = React.useMemo(() => {
    return [...categories].sort((a, b) => {
      const aCount = shortcuts.filter(s => s.category.id === a.id).length;
      const bCount = shortcuts.filter(s => s.category.id === b.id).length;
      return bCount - aCount; // Descending order
    });
  }, [categories, shortcuts]);
  
  return (
    <div className={cn('space-y-3', className)}>
      {sortedCategories.map(category => (
        <CategoryCard
          key={category.id}
          category={category}
          shortcuts={shortcuts}
          isSelected={selectedCategory === category.id}
          isExpanded={expandedCategories.has(category.id)}
          showCount={showCounts}
          size={size}
          onClick={() => onCategorySelect?.(selectedCategory === category.id ? null : category.id)}
          onToggleExpanded={() => toggleExpanded(category.id)}
        />
      ))}
    </div>
  );
};

const CategoryTabs: React.FC<{
  categories: ShortcutCategory[];
  shortcuts: ShortcutConfig[];
  selectedCategory?: string | null;
  onCategorySelect?: (categoryId: string | null) => void;
  showCounts?: boolean;
  className?: string;
}> = ({
  categories,
  shortcuts,
  selectedCategory,
  onCategorySelect,
  showCounts = true,
  className
}) => {
  const scrollContainerRef = React.useRef<HTMLDivElement>(null);
  
  // Add "All" tab
  const allTab = {
    id: null,
    name: 'All',
    displayName: 'All Categories',
    count: shortcuts.length
  };
  
  const tabs = [
    allTab,
    ...categories.map(category => ({
      ...category,
      count: shortcuts.filter(s => s.category.id === category.id).length
    }))
  ];
  
  return (
    <div className={cn('relative', className)}>
      <div 
        ref={scrollContainerRef}
        className="flex gap-2 overflow-x-auto scrollbar-hide pb-2"
        style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
      >
        {tabs.map(tab => (
          <button
            key={tab.id || 'all'}
            className={cn(
              'flex items-center gap-2 px-4 py-2 rounded-lg whitespace-nowrap transition-all',
              'glass-bg border backdrop-blur-sm hover:scale-105 active:scale-95',
              {
                'border-blue-400/50 bg-blue-500/20 text-blue-300': selectedCategory === tab.id,
                'border-white/20 text-white/70 hover:border-white/30 hover:text-white/90': selectedCategory !== tab.id,
              }
            )}
            onClick={() => onCategorySelect?.(tab.id)}
          >
            {tab.icon && (
              <span className="text-lg" role="img" aria-label={tab.name}>
                {tab.icon}
              </span>
            )}
            <span className="font-medium text-sm">
              {tab.displayName || tab.name}
            </span>
            {showCounts && tab.count !== undefined && (
              <span className={cn(
                'px-1.5 py-0.5 text-xs rounded-full font-medium',
                {
                  'bg-blue-400/30 text-blue-200': selectedCategory === tab.id,
                  'bg-white/10 text-white/60': selectedCategory !== tab.id,
                }
              )}>
                {tab.count}
              </span>
            )}
          </button>
        ))}
      </div>
      
      {/* Scroll indicators */}
      <div className="absolute top-0 left-0 w-4 h-full bg-gradient-to-r from-black/20 to-transparent pointer-events-none" />
      <div className="absolute top-0 right-0 w-4 h-full bg-gradient-to-l from-black/20 to-transparent pointer-events-none" />
    </div>
  );
};

const CategoryStats: React.FC<{
  categories: ShortcutCategory[];
  shortcuts: ShortcutConfig[];
  className?: string;
}> = ({ categories, shortcuts, className }) => {
  const stats = React.useMemo(() => {
    return categories.map(category => {
      const categoryShortcuts = shortcuts.filter(s => s.category.id === category.id);
      return {
        category,
        total: categoryShortcuts.length,
        conflicts: categoryShortcuts.filter(s => s.conflict).length,
        custom: categoryShortcuts.filter(s => s.isCustom).length,
        default: categoryShortcuts.filter(s => s.isDefault).length,
      };
    }).sort((a, b) => b.total - a.total);
  }, [categories, shortcuts]);
  
  const totalShortcuts = shortcuts.length;
  const totalConflicts = shortcuts.filter(s => s.conflict).length;
  const totalCustom = shortcuts.filter(s => s.isCustom).length;
  
  return (
    <div className={cn('space-y-4', className)}>
      {/* Overall stats */}
      <div className="glass-bg border border-white/20 rounded-lg p-4">
        <h3 className="text-sm font-semibold text-white/90 mb-3">Overview</h3>
        <div className="grid grid-cols-3 gap-4 text-center">
          <div>
            <div className="text-2xl font-bold text-white/90">{totalShortcuts}</div>
            <div className="text-xs text-white/60">Total Shortcuts</div>
          </div>
          <div>
            <div className="text-2xl font-bold text-red-400">{totalConflicts}</div>
            <div className="text-xs text-white/60">Conflicts</div>
          </div>
          <div>
            <div className="text-2xl font-bold text-purple-400">{totalCustom}</div>
            <div className="text-xs text-white/60">Custom</div>
          </div>
        </div>
      </div>
      
      {/* Category breakdown */}
      <div className="glass-bg border border-white/20 rounded-lg p-4">
        <h3 className="text-sm font-semibold text-white/90 mb-3">By Category</h3>
        <div className="space-y-3">
          {stats.map(stat => (
            <div key={stat.category.id} className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-sm" role="img" aria-label={stat.category.name}>
                  {stat.category.icon}
                </span>
                <span className="text-sm text-white/90">{stat.category.displayName}</span>
              </div>
              <div className="flex items-center gap-3 text-xs">
                <span className="text-white/70">{stat.total} total</span>
                {stat.conflicts > 0 && (
                  <span className="text-red-400">{stat.conflicts} conflicts</span>
                )}
                {stat.custom > 0 && (
                  <span className="text-purple-400">{stat.custom} custom</span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export const ShortcutCategories: React.FC<ShortcutCategoriesProps> = ({
  shortcuts,
  categories = DEFAULT_CATEGORIES,
  selectedCategory,
  onCategorySelect,
  showCounts = true,
  orientation = 'horizontal',
  size = 'md',
  className
}) => {
  if (orientation === 'horizontal') {
    return (
      <CategoryTabs
        categories={categories}
        shortcuts={shortcuts}
        selectedCategory={selectedCategory}
        onCategorySelect={onCategorySelect}
        showCounts={showCounts}
        className={className}
      />
    );
  }
  
  return (
    <CategoryList
      categories={categories}
      shortcuts={shortcuts}
      selectedCategory={selectedCategory}
      onCategorySelect={onCategorySelect}
      showCounts={showCounts}
      size={size}
      className={className}
    />
  );
};

export { CategoryStats };
export default ShortcutCategories;