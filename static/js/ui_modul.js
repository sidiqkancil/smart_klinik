/* ui_modul.js — safe final
   Behavior:
   - Desktop: compact toggle + hover open (unchanged)
   - Android/mobile: sidebar forced compact; clicking icons still navigates; tooltip still works
   - Defensive: check element existence before adding listeners
*/

/* -------------------------
   Helpers & feature-detect
   ------------------------- */
const isTouchDevice = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
const isAndroid = /Android/i.test(navigator.userAgent);

/* -------------------------
   Query elements (defensive)
   ------------------------- */
const sidebar = document.getElementById('sidebar');
const main = document.getElementById('main');
const hoverArea = document.getElementById('hover-area');
const tooltip = document.getElementById('tooltip');

const compactBtn = document.getElementById('compactBtn');
const darkModeToggle = document.getElementById('darkModeToggle');
const mobileMenuBtn = document.getElementById('mobileMenuBtn'); // optional

/* create mobile overlay if not present (safe) */
let mobileOverlay = document.getElementById('mobileOverlay');
if (!mobileOverlay) {
    mobileOverlay = document.createElement('div');
    mobileOverlay.id = 'mobileOverlay';
    mobileOverlay.className = 'mobile-overlay';
    document.body.appendChild(mobileOverlay);
}

/* -------------------------
   Safe listener helper
   ------------------------- */
function safeAddEvent(el, ev, fn) {
    if (!el) return;
    el.addEventListener(ev, fn);
}

/* -------------------------
   Dark mode (safe)
   ------------------------- */
safeAddEvent(darkModeToggle, 'click', () => {
    document.body.classList.toggle('dark-mode');
    try {
        localStorage.setItem('darkMode', document.body.classList.contains('dark-mode'));
    } catch (e) { /* ignore storage errors */ }
});
if (window.localStorage && localStorage.getItem('darkMode') === 'true') {
    document.body.classList.add('dark-mode');
}

/* -------------------------
   Compact toggle (DESKTOP ONLY)
   ------------------------- */
if (!isAndroid) {
    safeAddEvent(compactBtn, 'click', () => {
        if (!sidebar || !main) return;
        sidebar.classList.toggle('compact');
        main.classList.toggle('compact-main');
    });
} else {
    // Force compact on Android — keep minimal footprint
    if (sidebar) sidebar.classList.add('compact');
    if (main) main.classList.add('compact-main');
}

/* -------------------------
   Tooltip handling (clamped, touch-friendly)
   ------------------------- */
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

document.querySelectorAll('[data-tooltip]').forEach(el => {
    // mouse hover (desktop)
    safeAddEvent(el, 'mousemove', (e) => {
        if (isTouchDevice) return;
        if (!tooltip) return;
        tooltip.style.opacity = '1';
        tooltip.textContent = el.dataset.tooltip || '';
        const left = clamp(e.pageX + 8, 8, window.innerWidth - 220);
        const top = clamp(e.pageY + 18, 8, window.innerHeight - 40);
        tooltip.style.left = left + 'px';
        tooltip.style.top = top + 'px';
    });
    safeAddEvent(el, 'mouseleave', () => {
        if (!tooltip) return;
        tooltip.style.opacity = '0';
    });

    // touch: show briefly on tap (mobile)
    safeAddEvent(el, 'touchstart', (ev) => {
        if (!tooltip) return;
        tooltip.style.opacity = '1';
        tooltip.textContent = el.dataset.tooltip || '';
        const touch = ev.touches && ev.touches[0];
        const left = clamp((touch ? touch.pageX : window.innerWidth/2) + 6, 8, window.innerWidth - 220);
        const top = clamp((touch ? touch.pageY : window.innerHeight/2) + 18, 8, window.innerHeight - 40);
        tooltip.style.left = left + 'px';
        tooltip.style.top = top + 'px';
        setTimeout(() => { if (tooltip) tooltip.style.opacity = '0'; }, 1400);
    });
});

/* -------------------------
   Hover auto-open (DESKTOP only, safe)
   ------------------------- */
if (!isAndroid && hoverArea && sidebar) {
    safeAddEvent(hoverArea, 'mouseenter', () => {
        if (sidebar.classList.contains('compact')) {
            sidebar.classList.add('show-temp');
        }
    });
    safeAddEvent(sidebar, 'mouseleave', () => {
        sidebar.classList.remove('show-temp');
    });
}

/* -------------------------
   Mobile overlay + open/close (optional button)
   - If mobileMenuBtn exists, it toggles the sidebar overlay.
   - This is intentionally non-invasive: only attaches if element present.
   ------------------------- */
function openMobileSidebar() {
    if (!sidebar) return;
    sidebar.classList.add('mobile-open');
    if (mobileOverlay) mobileOverlay.classList.add('visible');
    document.body.classList.add('no-scroll');
}
function closeMobileSidebar() {
    if (!sidebar) return;
    sidebar.classList.remove('mobile-open');
    if (mobileOverlay) mobileOverlay.classList.remove('visible');
    document.body.classList.remove('no-scroll');
}

safeAddEvent(mobileOverlay, 'click', closeMobileSidebar);
safeAddEvent(document, 'keydown', (e) => { if (e.key === 'Escape') closeMobileSidebar(); });

if (mobileMenuBtn) {
    safeAddEvent(mobileMenuBtn, 'click', () => {
        if (!sidebar) return;
        if (sidebar.classList.contains('mobile-open')) closeMobileSidebar();
        else openMobileSidebar();
    });
}

/* -------------------------
   Responsive smart fix (Android landscape)
   - Keeps sidebar overlay-mode on narrow screens or Android landscape.
   ------------------------- */
function applyResponsiveFixes() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const isLandscape = w > h;
    if (!sidebar) return;

    if (w <= 900 || (isAndroid && isLandscape)) {
        sidebar.classList.add('mobile-mode');
        // On Android we keep compact (prevent accidental open)
        sidebar.classList.add('compact');
    } else {
        sidebar.classList.remove('mobile-mode');
        // ensure closed overlay
        sidebar.classList.remove('mobile-open');
        if (mobileOverlay) mobileOverlay.classList.remove('visible');
    }
}

applyResponsiveFixes();
safeAddEvent(window, 'resize', applyResponsiveFixes);
safeAddEvent(window, 'orientationchange', () => { setTimeout(applyResponsiveFixes, 120); });

/* -------------------------
   Prevent hover glitch on touch devices (also safe)
   ------------------------- */
if ('ontouchstart' in window) {
    document.documentElement.classList.add('touch-device');
}
