import { html, css, LitElement } from '../../assets/lit-core-2.7.4.min.js';
import { glassBaseStyles, glassAnimations } from '../shared/glassStyles.js';
import { teamContext } from '../shared/teamContext.js';

/**
 * Knowledge Search Component
 * Full-text search interface for team knowledge base
 * Supports filtering, highlighting, and real-time search
 */
export class KnowledgeSearch extends LitElement {
  static properties = {
    searchQuery: { type: String, state: true },
    searchResults: { type: Array, state: true },
    isSearching: { type: Boolean, state: true },
    selectedFilters: { type: Object, state: true },
    recentSearches: { type: Array, state: true },
    popularEntries: { type: Array, state: true },
    hasAccess: { type: Boolean, state: true },
    showFilters: { type: Boolean, state: true },
    sortBy: { type: String, state: true },
    totalResults: { type: Number, state: true }
  };

  static styles = [
    glassBaseStyles,
    glassAnimations,
    css`
      :host {
        display: block;
        width: 100%;
      }

      .knowledge-search {
        display: flex;
        flex-direction: column;
        height: 100%;
        gap: 12px;
      }

      .search-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 8px 12px;
        border-bottom: 1px solid rgba(255, 255, 255, 0.1);
      }

      .search-title {
        font-size: 12px;
        font-weight: 500;
        color: white;
      }

      .search-options {
        display: flex;
        align-items: center;
        gap: 6px;
      }

      .search-container {
        position: relative;
        padding: 0 12px;
      }

      .search-input-group {
        position: relative;
        display: flex;
        align-items: center;
      }

      .search-input {
        width: 100%;
        padding: 8px 12px 8px 32px;
        background: rgba(0, 0, 0, 0.2);
        border: 1px solid rgba(255, 255, 255, 0.2);
        border-radius: 20px;
        color: white;
        font-size: 11px;
        outline: none;
        transition: all 0.15s ease;
      }

      .search-input:focus {
        border-color: rgba(0, 122, 255, 0.6);
        box-shadow: 0 0 0 2px rgba(0, 122, 255, 0.1);
      }

      .search-input::placeholder {
        color: rgba(255, 255, 255, 0.4);
      }

      .search-icon {
        position: absolute;
        left: 10px;
        top: 50%;
        transform: translateY(-50%);
        width: 14px;
        height: 14px;
        color: rgba(255, 255, 255, 0.5);
        pointer-events: none;
      }

      .search-actions {
        position: absolute;
        right: 8px;
        top: 50%;
        transform: translateY(-50%);
        display: flex;
        align-items: center;
        gap: 4px;
      }

      .clear-search {
        width: 16px;
        height: 16px;
        border: none;
        background: rgba(255, 255, 255, 0.1);
        border-radius: 50%;
        color: rgba(255, 255, 255, 0.7);
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: all 0.15s ease;
        opacity: 0;
      }

      .search-input:not(:placeholder-shown) + .search-actions .clear-search {
        opacity: 1;
      }

      .clear-search:hover {
        background: rgba(255, 255, 255, 0.2);
        color: white;
      }

      .filters-section {
        padding: 0 12px;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }

      .filters-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        cursor: pointer;
      }

      .filters-title {
        font-size: 10px;
        font-weight: 500;
        color: rgba(255, 255, 255, 0.7);
        text-transform: uppercase;
        letter-spacing: 0.5px;
      }

      .expand-icon {
        width: 12px;
        height: 12px;
        color: rgba(255, 255, 255, 0.5);
        transition: transform 0.15s ease;
      }

      .filters-header.expanded .expand-icon {
        transform: rotate(180deg);
      }

      .filters-content {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }

      .filter-group {
        display: flex;
        flex-direction: column;
        gap: 4px;
      }

      .filter-group-title {
        font-size: 9px;
        color: rgba(255, 255, 255, 0.6);
        font-weight: 500;
      }

      .filter-options {
        display: flex;
        flex-wrap: wrap;
        gap: 4px;
      }

      .filter-chip {
        padding: 2px 8px;
        background: rgba(255, 255, 255, 0.05);
        border: 1px solid rgba(255, 255, 255, 0.1);
        border-radius: 12px;
        font-size: 9px;
        color: rgba(255, 255, 255, 0.7);
        cursor: pointer;
        transition: all 0.15s ease;
        white-space: nowrap;
      }

      .filter-chip:hover {
        background: rgba(255, 255, 255, 0.1);
        border-color: rgba(255, 255, 255, 0.2);
      }

      .filter-chip.active {
        background: rgba(0, 122, 255, 0.2);
        border-color: rgba(0, 122, 255, 0.4);
        color: rgba(0, 122, 255, 0.9);
      }

      .sort-section {
        padding: 0 12px;
        display: flex;
        align-items: center;
        gap: 8px;
      }

      .sort-label {
        font-size: 10px;
        color: rgba(255, 255, 255, 0.6);
        white-space: nowrap;
      }

      .sort-select {
        flex: 1;
        background: rgba(0, 0, 0, 0.2);
        border: 1px solid rgba(255, 255, 255, 0.2);
        color: white;
        border-radius: 4px;
        padding: 4px 6px;
        font-size: 10px;
        outline: none;
        cursor: pointer;
      }

      .sort-select:focus {
        border-color: rgba(0, 122, 255, 0.6);
      }

      .sort-select option {
        background: #1a1a1a;
        color: white;
      }

      .results-header {
        padding: 0 12px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        font-size: 10px;
        color: rgba(255, 255, 255, 0.6);
      }

      .results-count {
        display: flex;
        align-items: center;
        gap: 4px;
      }

      .search-results {
        flex: 1;
        overflow-y: auto;
        padding: 0 12px;
        min-height: 200px;
        max-height: 400px;
      }

      .search-results::-webkit-scrollbar {
        width: 6px;
      }

      .search-results::-webkit-scrollbar-track {
        background: rgba(255, 255, 255, 0.05);
        border-radius: 3px;
      }

      .search-results::-webkit-scrollbar-thumb {
        background: rgba(255, 255, 255, 0.2);
        border-radius: 3px;
      }

      .result-item {
        display: flex;
        flex-direction: column;
        gap: 6px;
        padding: 12px;
        margin-bottom: 8px;
        background: rgba(255, 255, 255, 0.05);
        border-radius: 6px;
        border: 1px solid rgba(255, 255, 255, 0.1);
        cursor: pointer;
        transition: all 0.15s ease;
      }

      .result-item:hover {
        background: rgba(255, 255, 255, 0.08);
        border-color: rgba(255, 255, 255, 0.2);
      }

      .result-header {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 8px;
      }

      .result-title {
        font-size: 12px;
        font-weight: 500;
        color: white;
        line-height: 1.3;
        margin-bottom: 2px;
      }

      .result-meta {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
      }

      .result-type {
        padding: 1px 6px;
        background: rgba(0, 122, 255, 0.2);
        color: rgba(0, 122, 255, 0.9);
        border-radius: 8px;
        font-size: 8px;
        font-weight: 500;
        text-transform: uppercase;
        letter-spacing: 0.3px;
      }

      .result-author {
        font-size: 9px;
        color: rgba(255, 255, 255, 0.5);
      }

      .result-date {
        font-size: 9px;
        color: rgba(255, 255, 255, 0.4);
      }

      .result-snippet {
        font-size: 10px;
        line-height: 1.4;
        color: rgba(255, 255, 255, 0.8);
        display: -webkit-box;
        -webkit-line-clamp: 3;
        -webkit-box-orient: vertical;
        overflow: hidden;
      }

      .highlight {
        background: rgba(255, 255, 0, 0.3);
        color: white;
        padding: 1px 2px;
        border-radius: 2px;
      }

      .result-tags {
        display: flex;
        flex-wrap: wrap;
        gap: 4px;
        margin-top: 4px;
      }

      .result-tag {
        padding: 1px 4px;
        background: rgba(255, 255, 255, 0.1);
        border-radius: 6px;
        font-size: 8px;
        color: rgba(255, 255, 255, 0.6);
      }

      .result-stats {
        display: flex;
        align-items: center;
        gap: 8px;
        margin-top: 4px;
        font-size: 8px;
        color: rgba(255, 255, 255, 0.4);
      }

      .stat-item {
        display: flex;
        align-items: center;
        gap: 2px;
      }

      .no-results {
        text-align: center;
        padding: 32px 16px;
        color: rgba(255, 255, 255, 0.5);
        font-size: 11px;
        line-height: 1.4;
      }

      .no-access-message {
        text-align: center;
        padding: 24px 16px;
        background: rgba(255, 193, 7, 0.1);
        border: 1px solid rgba(255, 193, 7, 0.2);
        border-radius: 4px;
        color: rgba(255, 193, 7, 0.9);
        font-size: 10px;
        line-height: 1.4;
        margin: 8px 12px;
      }

      .suggestions-section {
        padding: 0 12px;
      }

      .suggestions-title {
        font-size: 10px;
        font-weight: 500;
        color: rgba(255, 255, 255, 0.7);
        margin-bottom: 8px;
      }

      .suggestions-list {
        display: flex;
        flex-direction: column;
        gap: 4px;
      }

      .suggestion-item {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 6px 8px;
        background: rgba(255, 255, 255, 0.03);
        border-radius: 4px;
        cursor: pointer;
        transition: background-color 0.15s ease;
      }

      .suggestion-item:hover {
        background: rgba(255, 255, 255, 0.06);
      }

      .suggestion-icon {
        width: 12px;
        height: 12px;
        color: rgba(255, 255, 255, 0.5);
      }

      .suggestion-text {
        flex: 1;
        font-size: 10px;
        color: rgba(255, 255, 255, 0.7);
      }

      .search-loading {
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 20px;
        color: rgba(255, 255, 255, 0.6);
        font-size: 10px;
      }

      .loading-spinner {
        width: 12px;
        height: 12px;
        border: 1px solid rgba(255, 255, 255, 0.2);
        border-top: 1px solid rgba(255, 255, 255, 0.8);
        border-radius: 50%;
        animation: spin 1s linear infinite;
        margin-right: 8px;
      }

      @keyframes spin {
        0% { transform: rotate(0deg); }
        100% { transform: rotate(360deg); }
      }

      /* Recent searches animation */
      .suggestion-item.recent {
        animation: slideInSuggestion 0.2s ease-out;
      }

      @keyframes slideInSuggestion {
        from {
          opacity: 0;
          transform: translateX(-10px);
        }
        to {
          opacity: 1;
          transform: translateX(0);
        }
      }
    `
  ];

  constructor() {
    super();
    this.searchQuery = '';
    this.searchResults = [];
    this.isSearching = false;
    this.selectedFilters = {
      entryType: [],
      tags: [],
      author: [],
      dateRange: null
    };
    this.recentSearches = [];
    this.popularEntries = [];
    this.hasAccess = false;
    this.showFilters = false;
    this.sortBy = 'relevance';
    this.totalResults = 0;

    // Debounce search
    this.searchTimeout = null;

    // Bind methods
    this.handleTeamContextUpdate = this.handleTeamContextUpdate.bind(this);
    this.performSearch = this.performSearch.bind(this);
  }

  connectedCallback() {
    super.connectedCallback();
    
    // Check access permissions
    this.hasAccess = teamContext.canAccessKnowledge();
    
    // Listen to team context updates
    teamContext.on('contextInitialized', this.handleTeamContextUpdate);
    teamContext.on('teamSwitched', this.handleTeamContextUpdate);
    
    // Load initial data
    if (this.hasAccess) {
      this.loadPopularEntries();
      this.loadRecentSearches();
    }
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    
    // Clean up event listeners
    teamContext.off('contextInitialized', this.handleTeamContextUpdate);
    teamContext.off('teamSwitched', this.handleTeamContextUpdate);
    
    // Clear search timeout
    if (this.searchTimeout) {
      clearTimeout(this.searchTimeout);
    }
  }

  /**
   * Handle team context updates
   */
  handleTeamContextUpdate(data) {
    this.hasAccess = teamContext.canAccessKnowledge();
    
    if (this.hasAccess) {
      this.loadPopularEntries();
      this.loadRecentSearches();
    }
  }

  /**
   * Load popular knowledge entries
   */
  async loadPopularEntries() {
    if (!this.hasAccess || !teamContext.currentTeam) {
      return;
    }

    try {
      if (window.api && window.api.teamView) {
        const result = await window.api.teamView.getPopularKnowledge(teamContext.currentTeam.id);
        if (result.success) {
          this.popularEntries = result.entries || [];
        }
      }
    } catch (error) {
      console.error('[KnowledgeSearch] Failed to load popular entries:', error);
    }
  }

  /**
   * Load recent searches
   */
  loadRecentSearches() {
    try {
      const saved = localStorage.getItem(`glass_recent_searches_${teamContext.currentTeam?.id}`);
      if (saved) {
        this.recentSearches = JSON.parse(saved).slice(0, 5); // Limit to 5 recent searches
      }
    } catch (error) {
      console.error('[KnowledgeSearch] Failed to load recent searches:', error);
      this.recentSearches = [];
    }
  }

  /**
   * Save search to recent searches
   */
  saveRecentSearch(query) {
    if (!query.trim() || !teamContext.currentTeam) {
      return;
    }

    try {
      const recent = this.recentSearches.filter(search => search !== query);
      recent.unshift(query);
      const limited = recent.slice(0, 5);
      
      this.recentSearches = limited;
      localStorage.setItem(
        `glass_recent_searches_${teamContext.currentTeam.id}`, 
        JSON.stringify(limited)
      );
    } catch (error) {
      console.error('[KnowledgeSearch] Failed to save recent search:', error);
    }
  }

  /**
   * Handle search input
   */
  handleSearchInput(event) {
    this.searchQuery = event.target.value;
    
    // Clear previous timeout
    if (this.searchTimeout) {
      clearTimeout(this.searchTimeout);
    }
    
    // Debounce search
    if (this.searchQuery.trim().length >= 2) {
      this.searchTimeout = setTimeout(() => {
        this.performSearch();
      }, 300);
    } else if (this.searchQuery.trim().length === 0) {
      this.searchResults = [];
      this.totalResults = 0;
    }
  }

  /**
   * Perform knowledge search
   */
  async performSearch(query = null) {
    const searchTerm = query || this.searchQuery.trim();
    
    if (!searchTerm || searchTerm.length < 2 || !this.hasAccess) {
      return;
    }

    this.isSearching = true;

    try {
      if (window.api && window.api.teamView) {
        const result = await window.api.teamView.searchKnowledge({
          teamId: teamContext.currentTeam.id,
          query: searchTerm,
          filters: this.selectedFilters,
          sortBy: this.sortBy,
          limit: 50
        });

        if (result.success) {
          this.searchResults = result.entries || [];
          this.totalResults = result.totalCount || 0;
          
          // Save to recent searches
          if (!query) { // Only save if user typed it
            this.saveRecentSearch(searchTerm);
          }
          
          // Highlight search terms in results
          this.highlightSearchTerms(searchTerm);
        }
      }
    } catch (error) {
      console.error('[KnowledgeSearch] Search failed:', error);
      this.searchResults = [];
      this.totalResults = 0;
    }

    this.isSearching = false;
  }

  /**
   * Highlight search terms in results
   */
  highlightSearchTerms(query) {
    const terms = query.toLowerCase().split(' ').filter(term => term.length > 1);
    
    this.searchResults = this.searchResults.map(result => ({
      ...result,
      highlightedTitle: this.highlightText(result.title, terms),
      highlightedContent: this.highlightText(result.content, terms)
    }));
  }

  /**
   * Highlight text with search terms
   */
  highlightText(text, terms) {
    if (!text || terms.length === 0) return text;
    
    let highlightedText = text;
    
    terms.forEach(term => {
      const regex = new RegExp(`(${term})`, 'gi');
      highlightedText = highlightedText.replace(regex, '<span class="highlight">$1</span>');
    });
    
    return highlightedText;
  }

  /**
   * Clear search
   */
  clearSearch() {
    this.searchQuery = '';
    this.searchResults = [];
    this.totalResults = 0;
    
    const input = this.shadowRoot.querySelector('.search-input');
    if (input) {
      input.focus();
    }
  }

  /**
   * Toggle filters visibility
   */
  toggleFilters() {
    this.showFilters = !this.showFilters;
  }

  /**
   * Toggle filter option
   */
  toggleFilter(filterType, value) {
    const current = this.selectedFilters[filterType] || [];
    const index = current.indexOf(value);
    
    if (index === -1) {
      this.selectedFilters = {
        ...this.selectedFilters,
        [filterType]: [...current, value]
      };
    } else {
      this.selectedFilters = {
        ...this.selectedFilters,
        [filterType]: current.filter(v => v !== value)
      };
    }
    
    // Re-search if there's a query
    if (this.searchQuery.trim()) {
      this.performSearch();
    }
  }

  /**
   * Handle sort change
   */
  handleSortChange(event) {
    this.sortBy = event.target.value;
    
    // Re-search if there's a query
    if (this.searchQuery.trim()) {
      this.performSearch();
    }
  }

  /**
   * Handle result click
   */
  handleResultClick(result) {
    this.dispatchEvent(new CustomEvent('knowledge-selected', {
      detail: { entry: result },
      bubbles: true,
      composed: true
    }));
  }

  /**
   * Handle suggestion click
   */
  handleSuggestionClick(suggestion) {
    this.searchQuery = suggestion;
    this.performSearch();
    
    const input = this.shadowRoot.querySelector('.search-input');
    if (input) {
      input.focus();
    }
  }

  /**
   * Format relative time
   */
  formatRelativeTime(timestamp) {
    const date = new Date(timestamp);
    const now = new Date();
    const diffMs = now - date;
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    
    if (diffDays === 0) return 'Today';
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) return `${diffDays} days ago`;
    if (diffDays < 30) return `${Math.floor(diffDays / 7)} weeks ago`;
    if (diffDays < 365) return `${Math.floor(diffDays / 30)} months ago`;
    
    return `${Math.floor(diffDays / 365)} years ago`;
  }

  /**
   * Get entry type color
   */
  getEntryTypeColor(type) {
    const colors = {
      note: 'rgba(0, 122, 255, 0.2)',
      template: 'rgba(40, 167, 69, 0.2)',
      procedure: 'rgba(255, 193, 7, 0.2)',
      insight: 'rgba(138, 43, 226, 0.2)',
      script: 'rgba(255, 99, 71, 0.2)'
    };
    return colors[type] || 'rgba(108, 117, 125, 0.2)';
  }

  render() {
    if (!this.hasAccess) {
      return html`
        <div class="no-access-message">
          You don't have permission to access the team knowledge base.
        </div>
      `;
    }

    const showSuggestions = !this.searchQuery.trim() && !this.isSearching && this.searchResults.length === 0;

    return html`
      <div class="knowledge-search">
        <!-- Search Header -->
        <div class="search-header">
          <div class="search-title">Knowledge Search</div>
          <div class="search-options">
            <button 
              class="option-button ${this.showFilters ? 'active' : ''}"
              title="Toggle filters"
              @click=${this.toggleFilters}
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <polygon points="22,3 2,3 10,12.46 10,19 14,21 14,12.46"></polygon>
              </svg>
            </button>
          </div>
        </div>

        <!-- Search Input -->
        <div class="search-container">
          <div class="search-input-group">
            <svg class="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <circle cx="11" cy="11" r="8"></circle>
              <path d="M21 21L16.65 16.65"></path>
            </svg>
            <input
              type="text"
              class="search-input"
              placeholder="Search team knowledge..."
              .value=${this.searchQuery}
              @input=${this.handleSearchInput}
              @keydown=${(e) => e.key === 'Enter' && this.performSearch()}
            />
            <div class="search-actions">
              <button 
                class="clear-search"
                title="Clear search"
                @click=${this.clearSearch}
              >
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <line x1="18" y1="6" x2="6" y2="18"></line>
                  <line x1="6" y1="6" x2="18" y2="18"></line>
                </svg>
              </button>
            </div>
          </div>
        </div>

        <!-- Filters Section -->
        ${this.showFilters ? html`
          <div class="filters-section glass-fade-in">
            <div class="filters-content">
              <div class="filter-group">
                <div class="filter-group-title">Entry Type</div>
                <div class="filter-options">
                  ${['note', 'template', 'procedure', 'insight', 'script'].map(type => html`
                    <button 
                      class="filter-chip ${this.selectedFilters.entryType?.includes(type) ? 'active' : ''}"
                      @click=${() => this.toggleFilter('entryType', type)}
                    >
                      ${type}
                    </button>
                  `)}
                </div>
              </div>
            </div>
          </div>
        ` : ''}

        <!-- Sort Options -->
        <div class="sort-section">
          <span class="sort-label">Sort by:</span>
          <select 
            class="sort-select"
            .value=${this.sortBy}
            @change=${this.handleSortChange}
          >
            <option value="relevance">Relevance</option>
            <option value="date">Date (Newest)</option>
            <option value="usage">Most Used</option>
            <option value="author">Author</option>
          </select>
        </div>

        <!-- Results Header -->
        ${this.searchQuery.trim() || this.searchResults.length > 0 ? html`
          <div class="results-header">
            <div class="results-count">
              ${this.isSearching ? html`
                <div class="loading-spinner"></div>
                Searching...
              ` : `${this.totalResults} results`}
            </div>
          </div>
        ` : ''}

        <!-- Search Results / Suggestions -->
        <div class="search-results">
          ${this.isSearching ? html`
            <div class="search-loading">
              <div class="loading-spinner"></div>
              Searching knowledge base...
            </div>
          ` : showSuggestions ? html`
            <div class="suggestions-section">
              ${this.recentSearches.length > 0 ? html`
                <div class="suggestions-title">Recent Searches</div>
                <div class="suggestions-list">
                  ${this.recentSearches.map(search => html`
                    <div 
                      class="suggestion-item recent"
                      @click=${() => this.handleSuggestionClick(search)}
                    >
                      <svg class="suggestion-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <polyline points="1 4 1 10 7 10"></polyline>
                        <path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"></path>
                      </svg>
                      <span class="suggestion-text">${search}</span>
                    </div>
                  `)}
                </div>
              ` : ''}

              ${this.popularEntries.length > 0 ? html`
                <div class="suggestions-title" style="margin-top: 16px;">Popular Knowledge</div>
                <div class="suggestions-list">
                  ${this.popularEntries.slice(0, 5).map(entry => html`
                    <div 
                      class="suggestion-item"
                      @click=${() => this.handleResultClick(entry)}
                    >
                      <svg class="suggestion-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"></path>
                        <polyline points="14,2 14,8 20,8"></polyline>
                        <line x1="16" y1="13" x2="8" y2="13"></line>
                        <line x1="16" y1="17" x2="8" y2="17"></line>
                        <polyline points="10,9 9,9 8,9"></polyline>
                      </svg>
                      <span class="suggestion-text">${entry.title}</span>
                    </div>
                  `)}
                </div>
              ` : ''}
            </div>
          ` : this.searchResults.length === 0 && this.searchQuery.trim() ? html`
            <div class="no-results">
              No knowledge entries found for "<strong>${this.searchQuery}</strong>"<br>
              Try different keywords or check your filters.
            </div>
          ` : this.searchResults.map(result => html`
            <div 
              class="result-item"
              @click=${() => this.handleResultClick(result)}
            >
              <div class="result-header">
                <div>
                  <div 
                    class="result-title"
                    .innerHTML=${result.highlightedTitle || result.title}
                  ></div>
                  <div class="result-meta">
                    <span 
                      class="result-type"
                      style="background: ${this.getEntryTypeColor(result.entry_type)}"
                    >
                      ${result.entry_type}
                    </span>
                    <span class="result-author">by ${result.created_by_name}</span>
                    <span class="result-date">${this.formatRelativeTime(result.updated_at)}</span>
                  </div>
                </div>
              </div>

              <div 
                class="result-snippet"
                .innerHTML=${result.highlightedContent || result.content}
              ></div>

              ${result.tags?.length > 0 ? html`
                <div class="result-tags">
                  ${result.tags.slice(0, 5).map(tag => html`
                    <span class="result-tag">${tag}</span>
                  `)}
                </div>
              ` : ''}

              <div class="result-stats">
                <div class="stat-item">
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                    <circle cx="12" cy="12" r="3"></circle>
                  </svg>
                  ${result.usage_count || 0} views
                </div>
                ${result.linked_sessions?.length > 0 ? html`
                  <div class="stat-item">
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path>
                      <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path>
                    </svg>
                    ${result.linked_sessions.length} sessions
                  </div>
                ` : ''}
              </div>
            </div>
          `)}
        </div>
      </div>
    `;
  }
}

customElements.define('knowledge-search', KnowledgeSearch);