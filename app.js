// DOM Elements
const els = {
    navbar: document.getElementById('navbar'),
    menuBtn: document.getElementById('menu-btn'),
    openFileBtn: document.getElementById('open-file-btn'),
    fileInput: document.getElementById('file-input'),
    sidebarOverlay: document.getElementById('sidebar-overlay'),
    sidebar: document.getElementById('sidebar'),
    closeSidebarBtn: document.getElementById('close-sidebar-btn'),
    tabBtns: document.querySelectorAll('.tab-btn'),
    tabContents: document.querySelectorAll('.tab-content'),
    bookTitle: document.getElementById('book-title'),
    welcomeScreen: document.getElementById('welcome-screen'),
    welcomeOpenBtn: document.getElementById('welcome-open-btn'),
    readerContent: document.getElementById('reader-content'),
    tocList: document.getElementById('toc-list'),
    tocEmpty: document.getElementById('toc-empty'),
    fabMenu: document.getElementById('fab-menu'),
    toast: document.getElementById('toast'),
    // Settings
    settingBtns: document.querySelectorAll('.setting-btn'),
    fontSizeSlider: document.getElementById('font-size-slider'),
    fontSizeVal: document.getElementById('font-size-val'),
    lineHeightSlider: document.getElementById('line-height-slider'),
    lineHeightVal: document.getElementById('line-height-val'),
    resetSettingsBtn: document.getElementById('reset-settings-btn'),
    // Chapter Navigation
    prevBtns: document.querySelectorAll('.prev-chap-btn'),
    nextBtns: document.querySelectorAll('.next-chap-btn'),
    readerWrapper: document.getElementById('reader-wrapper')
};

// State
let state = {
    currentFileName: '',
    currentFileIndex: -1,
    playlist: [], // Array of File objects
    settings: {
        theme: 'light',
        dir: 'horizontal',
        font: 'gothic',
        fontSize: 100, // percentage
        lineHeight: 1.8
    }
};

const DEFAULT_SETTINGS = JSON.parse(JSON.stringify(state.settings));

// Initialization
function init() {
    loadSettings();
    applySettings();
    bindEvents();

    // Check if there was a previously read book's scroll position
    // (In a real app, we might also store the book content in IndexedDB, 
    // but for now, we rely on the user opening the file again)
}

// ---------------- UI & Events ----------------

function bindEvents() {
    // Top Bar & Menus
    els.menuBtn.addEventListener('click', toggleSidebar);
    els.fabMenu.addEventListener('click', toggleSidebar);
    els.closeSidebarBtn.addEventListener('click', closeSidebar);
    els.sidebarOverlay.addEventListener('click', closeSidebar);

    // File Opening
    els.openFileBtn.addEventListener('click', () => els.fileInput.click());
    els.welcomeOpenBtn.addEventListener('click', () => els.fileInput.click());
    els.fileInput.addEventListener('change', handleFileSelect);

    // Sidebar Tabs
    els.tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            els.tabBtns.forEach(b => b.classList.remove('active'));
            els.tabContents.forEach(c => c.classList.remove('active'));

            btn.classList.add('active');
            document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
        });
    });

    // Settings Buttons
    els.settingBtns.forEach(btn => {
        btn.addEventListener('click', (e) => {
            const setting = e.target.dataset.setting;
            const value = e.target.dataset.value;
            updateSetting(setting, value);
        });
    });

    // Sliders
    els.fontSizeSlider.addEventListener('input', (e) => {
        const val = e.target.value;
        els.fontSizeVal.textContent = `${val}%`;
        document.documentElement.style.setProperty('--reading-font-size', `${val * 0.16}px`);
    });
    els.fontSizeSlider.addEventListener('change', (e) => {
        updateSetting('fontSize', parseInt(e.target.value));
    });

    els.lineHeightSlider.addEventListener('input', (e) => {
        const val = e.target.value;
        els.lineHeightVal.textContent = val;
        document.documentElement.style.setProperty('--reading-line-height', val);
    });
    els.lineHeightSlider.addEventListener('change', (e) => {
        updateSetting('lineHeight', parseFloat(e.target.value));
    });

    // Reset Settings
    els.resetSettingsBtn.addEventListener('click', () => {
        state.settings = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
        saveSettings();
        applySettings();
        showToast('設定をリセットしました');
    });

    // Chapter Navigation
    els.prevBtns.forEach(btn => btn.addEventListener('click', loadPrevChapter));
    els.nextBtns.forEach(btn => btn.addEventListener('click', loadNextChapter));

    // Scroll Handler (Save bookmark & Navbar auto-hide)
    let lastScrollY = window.scrollY;
    let scrollTimeout;

    // For horizontal direction scrolling is standard Y axis
    // For vertical direction (vertical-rl), scrolling on PC is X axis, on touch is X/Y depending on device
    window.addEventListener('scroll', () => {
        // Auto-hide navbar
        if (state.settings.dir === 'horizontal') {
            if (window.scrollY > lastScrollY && window.scrollY > 100) {
                els.navbar.classList.add('nav-hidden');
            } else {
                els.navbar.classList.remove('nav-hidden');
            }
            lastScrollY = window.scrollY;
        }

        // Debounce scroll saving
        clearTimeout(scrollTimeout);
        scrollTimeout = setTimeout(saveBookmark, 1000);
    }, { passive: true });
}

// ---------------- File Handling & Parsing ----------------

function handleFileSelect(e) {
    const files = Array.from(e.target.files);
    if (files.length === 0) return;

    // Reset input so the same files can be re-selected if needed
    e.target.value = '';

    // Filter only md/txt and sort them alphabetically (which works perfectly for 001_..., 002_...)
    state.playlist = files
        .filter(f => f.name.endsWith('.md') || f.name.endsWith('.txt'))
        .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));

    if (state.playlist.length === 0) {
        showToast('読み込めるMarkdownファイルが見つかりません');
        return;
    }

    // Always load the first file from the selected batch
    loadFileByIndex(0);
}

function loadFileByIndex(index) {
    if (index < 0 || index >= state.playlist.length) return;

    const file = state.playlist[index];
    state.currentFileIndex = index;
    state.currentFileName = file.name.replace(/\.[^/.]+$/, "");
    els.bookTitle.textContent = state.currentFileName;

    const reader = new FileReader();
    reader.onload = (event) => {
        const textArea = event.target.result;
        renderMarkdown(textArea);

        // Hide welcome, show content
        els.welcomeScreen.classList.add('hidden');
        els.readerWrapper.classList.remove('hidden');
        els.fabMenu.classList.remove('hidden');

        // Change default font to Mincho when a novel is loaded (if setting wasn't manually touched)
        if (state.settings.font === 'gothic' && !localStorage.getItem('novelSettingsSaved')) {
            updateSetting('font', 'mincho');
        }

        generateTOC();
        updateNavButtons();

        // When changing chapters via Next/Prev, we usually want to start at the top
        // But if reloading the app, we want to restore bookmark.
        // Let's restore bookmark first. If it's a new chapter (pos=0), it just scrolls to top.
        restoreBookmark();

        // Show context
        if (state.playlist.length > 1) {
            showToast(`[${index + 1}/${state.playlist.length}] 読み込み完了`);
        } else {
            showToast('読み込み完了');
        }
    };

    reader.onerror = () => {
        showToast('ファイルの読み込みに失敗しました');
    };

    reader.readAsText(file);
}

function updateNavButtons() {
    const isFirst = state.currentFileIndex <= 0;
    const isLast = state.currentFileIndex >= state.playlist.length - 1;

    els.prevBtns.forEach(btn => {
        btn.disabled = isFirst;
    });

    els.nextBtns.forEach(btn => {
        btn.disabled = isLast;
    });
}

function loadNextChapter() {
    if (state.currentFileIndex < state.playlist.length - 1) {
        loadFileByIndex(state.currentFileIndex + 1);
        window.scrollTo(0, 0); // Force top
    }
}

function loadPrevChapter() {
    if (state.currentFileIndex > 0) {
        loadFileByIndex(state.currentFileIndex - 1);
        window.scrollTo(0, 0); // Force top
    }
}

function renderMarkdown(mdText) {
    // Use marked.js to parse MD to HTML
    // Configure marked to use standard settings
    marked.setOptions({
        gfm: true,
        breaks: true, // translate newlines to <br>
    });

    const html = marked.parse(mdText);
    els.readerContent.innerHTML = html;
}

// ---------------- Table of Contents ----------------

function generateTOC() {
    els.tocList.innerHTML = '';
    const headings = els.readerContent.querySelectorAll('h1, h2, h3');

    if (headings.length === 0) {
        els.tocEmpty.style.display = 'block';
        return;
    }

    els.tocEmpty.style.display = 'none';

    headings.forEach((heading, index) => {
        // Generate an ID if it doesn't have one
        if (!heading.id) {
            heading.id = `toc-heading-${index}`;
        }

        const li = document.createElement('li');
        const a = document.createElement('a');
        a.href = `#${heading.id}`;
        a.textContent = heading.textContent;
        // Add class based on heading level for styling (indentation)
        a.className = `toc-${heading.tagName.toLowerCase()}`;

        // Smooth scroll and close sidebar on click
        a.addEventListener('click', (e) => {
            e.preventDefault();

            // Special handling for vertical writing mode scrolling
            if (state.settings.dir === 'vertical') {
                const container = window;
                // scrollIntoView is standard but behavior differs in vertical-rl
                heading.scrollIntoView({ behavior: 'smooth', block: 'start' });
            } else {
                const offset = heading.getBoundingClientRect().top + window.scrollY - 80; // account for navbar
                window.scrollTo({ top: offset, behavior: 'smooth' });
            }

            closeSidebar();
        });

        li.appendChild(a);
        els.tocList.appendChild(li);
    });
}

// ---------------- Settings Management ----------------

function updateSetting(key, value) {
    state.settings[key] = value;
    applySettings();
    saveSettings();
}

function applySettings() {
    const s = state.settings;

    // Apply classes to body
    document.body.className = `theme-${s.theme} font-${s.font} dir-${s.dir}`;

    // Update active buttons in UI
    els.settingBtns.forEach(btn => {
        const key = btn.dataset.setting;
        const val = btn.dataset.value;
        if (s[key] === val) {
            btn.classList.add('active');
        } else {
            btn.classList.remove('active');
        }
    });

    // Update Sliders
    els.fontSizeSlider.value = s.fontSize;
    els.fontSizeVal.textContent = `${s.fontSize}%`;
    document.documentElement.style.setProperty('--reading-font-size', `${s.fontSize * 0.16}px`);

    els.lineHeightSlider.value = s.lineHeight;
    els.lineHeightVal.textContent = s.lineHeight;
    document.documentElement.style.setProperty('--reading-line-height', s.lineHeight);

    // Specific logic for vertical reading (hide top nav for better immersion, rely on FAB)
    if (s.dir === 'vertical') {
        els.navbar.classList.add('nav-hidden');
    } else {
        els.navbar.classList.remove('nav-hidden');
    }

    // Force redraw layout fix for webkit sometimes
    document.body.style.display = 'none';
    document.body.offsetHeight;
    document.body.style.display = '';
}

function saveSettings() {
    localStorage.setItem('novelSettings', JSON.stringify(state.settings));
    localStorage.setItem('novelSettingsSaved', 'true');
}

function loadSettings() {
    const saved = localStorage.getItem('novelSettings');
    if (saved) {
        try {
            state.settings = { ...DEFAULT_SETTINGS, ...JSON.parse(saved) };
        } catch (e) {
            console.error("Settings load failed", e);
        }
    }
}

// ---------------- Bookmark (Scroll Position) ----------------

function saveBookmark() {
    if (!state.currentFileName) return;

    let pos;
    if (state.settings.dir === 'vertical') {
        pos = document.scrollingElement.scrollLeft;
    } else {
        pos = window.scrollY;
    }

    localStorage.setItem(`bookmark_${state.currentFileName}`, pos);
}

function restoreBookmark() {
    if (!state.currentFileName) return;

    const pos = localStorage.getItem(`bookmark_${state.currentFileName}`);
    if (pos) {
        const targetPos = parseInt(pos);

        // Need a small timeout to ensure DOM is fully rendered and layout calculated
        setTimeout(() => {
            if (state.settings.dir === 'vertical') {
                window.scrollTo(targetPos, 0);
            } else {
                window.scrollTo(0, targetPos);
            }
            if (targetPos > 0) showToast('前回の続きから再開しました');
        }, 100);
    } else {
        window.scrollTo(0, 0);
    }
}

// ---------------- Utils ----------------

function toggleSidebar() {
    const isActive = els.sidebar.classList.contains('active');
    if (isActive) closeSidebar();
    else openSidebar();
}

function openSidebar() {
    els.sidebar.classList.add('active');
    els.sidebarOverlay.classList.add('active');
}

function closeSidebar() {
    els.sidebar.classList.remove('active');
    els.sidebarOverlay.classList.remove('active');
}

let toastTimeout;
function showToast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.add('show');

    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => {
        els.toast.classList.remove('show');
    }, 3000);
}

// Run app
document.addEventListener('DOMContentLoaded', init);
