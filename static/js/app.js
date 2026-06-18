document.addEventListener('DOMContentLoaded', () => {
    // DOM Elements
    const refreshBtn = document.getElementById('refresh-btn');
    const refreshIcon = document.getElementById('refresh-icon');
    const searchInput = document.getElementById('search-input');
    const filterTagsContainer = document.getElementById('filter-tags-container');
    const timelineFeed = document.getElementById('timeline-feed');
    const feedLoader = document.getElementById('feed-loader');
    const emptyState = document.getElementById('empty-state');
    const feedStatusText = document.getElementById('feed-status-text');
    
    // Stats elements
    const statTotalCount = document.getElementById('stat-total-count');
    const statLastUpdated = document.getElementById('stat-last-updated');
    
    // Composer Elements
    const composerPlaceholder = document.getElementById('composer-placeholder');
    const composerActive = document.getElementById('composer-active');
    const tweetTextarea = document.getElementById('tweet-textarea');
    const tweetBtn = document.getElementById('tweet-btn');
    const charCount = document.getElementById('char-count');
    const charWarning = document.getElementById('char-warning');
    const progressCircle = document.getElementById('progress-circle');
    
    // Reference Panel Elements
    const refType = document.getElementById('ref-type');
    const refDate = document.getElementById('ref-date');
    const refDesc = document.getElementById('ref-desc');

    // App State
    let releaseNotes = [];
    let activeFilter = 'all';
    let searchQuery = '';
    let selectedUpdateId = null;

    // Type styling mappings
    const typeConfigs = {
        'feature': { color: 'var(--color-feature)', bg: 'rgba(56, 189, 248, 0.08)', border: 'rgba(56, 189, 248, 0.25)' },
        'announcement': { color: 'var(--color-announcement)', bg: 'rgba(168, 85, 247, 0.08)', border: 'rgba(168, 85, 247, 0.25)' },
        'fix': { color: 'var(--color-fix)', bg: 'rgba(52, 211, 153, 0.08)', border: 'rgba(52, 211, 153, 0.25)' },
        'deprecated': { color: 'var(--color-deprecated)', bg: 'rgba(251, 146, 60, 0.08)', border: 'rgba(251, 146, 60, 0.25)' },
        'general': { color: 'var(--color-general)', bg: 'rgba(148, 163, 184, 0.08)', border: 'rgba(148, 163, 184, 0.25)' }
    };

    // Initialize Progress Ring
    const circleRadius = 14;
    const circumference = 2 * Math.PI * circleRadius;
    progressCircle.style.strokeDasharray = `${circumference} ${circumference}`;
    progressCircle.style.strokeDashoffset = circumference;

    // Fetch Release Notes
    async function fetchReleaseNotes(isRefresh = false) {
        try {
            setLoadingState(true);
            const response = await fetch(`/api/release-notes${isRefresh ? '?refresh=true' : ''}`);
            const data = await response.json();
            
            if (data.status === 'success') {
                releaseNotes = data.updates;
                updateStats();
                buildFilterTags();
                renderFeed();
                feedStatusText.textContent = `Showing all ${releaseNotes.length} latest updates`;
            } else {
                showErrorState(data.message || 'Failed to fetch release notes.');
            }
        } catch (error) {
            console.error('Error fetching release notes:', error);
            showErrorState('Failed to fetch release notes. Check backend server.');
        } finally {
            setLoadingState(false);
        }
    }

    // Set UI Loading State
    function setLoadingState(isLoading) {
        if (isLoading) {
            refreshIcon.classList.add('spin');
            refreshBtn.disabled = true;
            feedLoader.style.display = 'flex';
            timelineFeed.style.display = 'none';
            emptyState.style.display = 'none';
        } else {
            refreshIcon.classList.remove('spin');
            refreshBtn.disabled = false;
            feedLoader.style.display = 'none';
        }
    }

    // Show Error State
    function showErrorState(message) {
        feedStatusText.textContent = 'Error syncing updates';
        timelineFeed.style.display = 'none';
        emptyState.style.display = 'flex';
        emptyState.querySelector('h3').textContent = 'Sync Failed';
        emptyState.querySelector('p').textContent = message;
    }

    // Update Sidebar Stats
    function updateStats() {
        statTotalCount.textContent = releaseNotes.length;
        const now = new Date();
        const hours = String(now.getHours()).padStart(2, '0');
        const minutes = String(now.getMinutes()).padStart(2, '0');
        const seconds = String(now.getSeconds()).padStart(2, '0');
        statLastUpdated.textContent = `${hours}:${minutes}:${seconds}`;
    }

    // Generate Dynamic Type Filter Tags
    function buildFilterTags() {
        const types = new Set();
        releaseNotes.forEach(note => {
            if (note.type) {
                types.add(note.type.toLowerCase());
            }
        });

        // Clear existing dynamic tags
        const tags = Array.from(filterTagsContainer.querySelectorAll('.filter-tag'));
        tags.forEach(tag => {
            if (tag.dataset.type !== 'all') {
                tag.remove();
            }
        });

        // Add types
        types.forEach(type => {
            const btn = document.createElement('button');
            btn.className = `filter-tag`;
            btn.dataset.type = type;
            
            const typeClass = typeConfigs[type] ? type : 'general';
            btn.innerHTML = `<span class="tag-color tag-${typeClass}"></span>${capitalize(type)}`;
            
            btn.addEventListener('click', () => {
                setActiveFilter(type);
            });
            
            filterTagsContainer.appendChild(btn);
        });

        // Set listener on the "All" tag in case of rebuild
        const allTag = filterTagsContainer.querySelector('[data-type="all"]');
        allTag.onclick = () => setActiveFilter('all');
    }

    // Set Active Filter
    function setActiveFilter(filter) {
        activeFilter = filter.toLowerCase();
        
        // Update tag active classes
        const tags = filterTagsContainer.querySelectorAll('.filter-tag');
        tags.forEach(tag => {
            if (tag.dataset.type.toLowerCase() === activeFilter) {
                tag.classList.add('active');
            } else {
                tag.classList.remove('active');
            }
        });

        renderFeed();
    }

    // Render Timeline Feed Cards
    function renderFeed() {
        // Filter release notes
        const filteredNotes = releaseNotes.filter(note => {
            const typeMatches = activeFilter === 'all' || (note.type && note.type.toLowerCase() === activeFilter);
            
            const searchLower = searchQuery.toLowerCase();
            const searchMatches = !searchQuery || 
                (note.date && note.date.toLowerCase().includes(searchLower)) ||
                (note.type && note.type.toLowerCase().includes(searchLower)) ||
                (note.summary_text && note.summary_text.toLowerCase().includes(searchLower));
                
            return typeMatches && searchMatches;
        });

        // Clear previous cards
        timelineFeed.innerHTML = '';

        if (filteredNotes.length === 0) {
            timelineFeed.style.display = 'none';
            emptyState.style.display = 'flex';
            emptyState.querySelector('h3').textContent = 'No release notes found';
            emptyState.querySelector('p').textContent = 'Try checking another filter or adjusting your search term.';
            return;
        }

        emptyState.style.display = 'none';
        timelineFeed.style.display = 'flex';

        filteredNotes.forEach((note, index) => {
            const typeKey = note.type.toLowerCase();
            const config = typeConfigs[typeKey] || typeConfigs['general'];
            
            const card = document.createElement('article');
            card.className = `release-card fade-in`;
            card.style.animationDelay = `${index * 0.05}s`;
            card.style.setProperty('--type-color', config.color);
            card.style.setProperty('--type-bg', config.bg);
            card.style.setProperty('--type-border', config.border);
            card.dataset.id = note.id;

            if (selectedUpdateId === note.id) {
                card.classList.add('selected');
            }

            card.innerHTML = `
                <div class="release-card-header">
                    <span class="release-type-badge">${note.type}</span>
                    <span class="release-date">${note.date}</span>
                </div>
                <div class="release-body">
                    ${note.content_html}
                </div>
                <div class="release-card-actions">
                    <button class="btn-card-action" aria-label="Share this update to X">
                        <i class="fa-brands fa-x-twitter"></i>
                        <span>${selectedUpdateId === note.id ? 'Selected' : 'Share Update'}</span>
                    </button>
                </div>
            `;

            // Click listener for selecting the card
            card.addEventListener('click', (e) => {
                // If they clicked on an anchor link inside, don't trigger selection
                if (e.target.tagName === 'A') return;
                
                selectUpdate(note);
            });

            timelineFeed.appendChild(card);
        });
    }

    // Select an Update and Open Composer
    function selectUpdate(note) {
        selectedUpdateId = note.id;
        
        // Highlight active card
        const cards = timelineFeed.querySelectorAll('.release-card');
        cards.forEach(card => {
            if (card.dataset.id === note.id) {
                card.classList.add('selected');
                const actionBtn = card.querySelector('.btn-card-action span');
                if (actionBtn) actionBtn.textContent = 'Selected';
            } else {
                card.classList.remove('selected');
                const actionBtn = card.querySelector('.btn-card-action span');
                if (actionBtn) actionBtn.textContent = 'Share Update';
            }
        });

        // Show composer
        composerPlaceholder.style.display = 'none';
        composerActive.style.display = 'flex';

        // Prepopulate reference card
        refType.textContent = note.type;
        refType.style.color = typeConfigs[note.type.toLowerCase()]?.color || 'var(--color-general)';
        refDate.textContent = note.date;
        refDesc.textContent = note.summary_text;

        // Build pre-populated tweet content
        const maxTextLen = 140; // Max summary content in tweet
        let cleanText = note.summary_text;
        if (cleanText.length > maxTextLen) {
            cleanText = cleanText.substring(0, maxTextLen) + '...';
        }

        const defaultTweetText = `📢 BigQuery [${note.type}] (${note.date}):\n${cleanText}\n\n#BigQuery #GoogleCloud #DataWarehousing\nhttps://cloud.google.com/bigquery`;
        
        tweetTextarea.value = defaultTweetText;
        updateTweetCounter();
    }

    // Update Character Counter and Ring
    function updateTweetCounter() {
        const text = tweetTextarea.value;
        const length = text.length;
        const limit = 280;
        const remaining = limit - length;

        charCount.textContent = remaining;

        // Calculate progress ring percentage
        const percentage = Math.min(length / limit, 1);
        const offset = circumference - (percentage * circumference);
        progressCircle.style.strokeDashoffset = offset;

        // Color states for the character count ring
        if (remaining < 0) {
            // Over limit
            progressCircle.style.stroke = '#ef4444'; // Red
            charCount.style.color = '#ef4444';
            charWarning.style.display = 'block';
            tweetBtn.disabled = true;
        } else if (remaining <= 20) {
            // Warning state (close to 280)
            progressCircle.style.stroke = '#ffb703'; // Amber
            charCount.style.color = '#ffb703';
            charWarning.style.display = 'none';
            tweetBtn.disabled = false;
        } else {
            // Good state
            progressCircle.style.stroke = '#1da1f2'; // Twitter Blue
            charCount.style.color = 'var(--text-secondary)';
            charWarning.style.display = 'none';
            tweetBtn.disabled = false;
        }
    }

    // Capitalize Type helper
    function capitalize(str) {
        if (!str) return '';
        return str.charAt(0).toUpperCase() + str.slice(1);
    }

    // Trigger Twitter Intent
    function shareOnTwitter() {
        const text = tweetTextarea.value;
        const twitterUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
        window.open(twitterUrl, '_blank', 'noopener,noreferrer');
    }

    // Event Listeners
    refreshBtn.addEventListener('click', () => fetchReleaseNotes(true));
    
    // Live Search
    searchInput.addEventListener('input', (e) => {
        searchQuery = e.target.value.trim();
        renderFeed();
    });

    // Real-time tweet length updates
    tweetTextarea.addEventListener('input', updateTweetCounter);

    // Share Tweet action
    tweetBtn.addEventListener('click', shareOnTwitter);

    // Initial load
    fetchReleaseNotes();
});
