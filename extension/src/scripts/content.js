console.log("Kick Unlocker: Content script loaded (v21.3 - capture registry + chat watchdog)");

// ---- Capture registry lookup (rid.feeltheheat.tech) ----
const CAPTURE_API = "https://rid.feeltheheat.tech";

function ulidFromLocation() {
    const parts = window.location.pathname.split("/").filter(Boolean);
    const i = parts.indexOf("videos");
    if (i !== -1 && parts[i + 1]) return parts[i + 1];
    if (parts[0] === "video" && parts[1]) return parts[1];
    const m = window.location.pathname.match(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i);
    return m ? m[1] : null;
}

function isAllowedStreamUrl(url) {
    try {
        const u = new URL(url);
        return u.protocol === 'https:' &&
               u.hostname === 'stream.kick.com' &&
               u.pathname.endsWith('.m3u8');
    } catch (e) {
        return false;
    }
}

async function resolveViaCapture(ulid) {
    ulid = ulid || ulidFromLocation();
    if (!ulid) return null;
    try {
        const r = await fetch(`${CAPTURE_API}/rid/${encodeURIComponent(ulid)}`, { cache: "no-store" });
        if (!r.ok) return null;
        const j = await r.json();
        if (j) {
            const cid = Number(j.channel_id);
            j.channel_id = (j.channel_id != null && Number.isInteger(cid) && cid > 0) ? cid : null;
            if (typeof j.channel_slug === 'string') {
                j.channel_slug = j.channel_slug.replace(/[^a-zA-Z0-9_-]/g, '');
            }
        }
        if (j && j.url) {
            if (!isAllowedStreamUrl(j.url)) {
                console.warn("[capture] rejected non-Kick url", j.url);
                return null;
            }
            console.log("[capture] hit", ulid, j.url);
            return j;
        }
    } catch (e) { console.warn("[capture] lookup failed", e); }
    return null;
}

let activeHls = null;
let isUnlocking = false;
let latestReleasePromise = null;
let activePlayerUi = null;
let activeChatController = null;
let activeChatWatchdog = null;
let globalPlayerListenersBound = false;

// --- SVG ICONS ---
const ICONS = {
    play: `<svg viewBox="0 0 24 24" style="width:24px;height:24px;fill:white;"><path d="M8 5v14l11-7z"/></svg>`,
    pause: `<svg viewBox="0 0 24 24" style="width:24px;height:24px;fill:white;"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>`,
    maximize: `<svg viewBox="0 0 24 24" style="width:24px;height:24px;fill:white;"><path d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z"/></svg>`,
    settings: `<svg viewBox="0 0 24 24" style="width:24px;height:24px;fill:white;"><path d="M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58c.18-.14.23-.41.12-.61l-1.92-3.32c-.12-.22-.37-.29-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54c-.04-.24-.24-.41-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L5.09 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58c-.18.14-.23.41-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.58 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6-3.6 3.6z"/></svg>`,
    update: `<svg width="98" height="96" viewBox="0 0 98 96" fill="none" xmlns="http://www.w3.org/2000/svg" style="width:18px;height:18px;"><g clip-path="url(#clip0_730_27136)"><path d="M41.4395 69.3848C28.8066 67.8535 19.9062 58.7617 19.9062 46.9902C19.9062 42.2051 21.6289 37.0371 24.5 33.5918C23.2559 30.4336 23.4473 23.7344 24.8828 20.959C28.7109 20.4805 33.8789 22.4902 36.9414 25.2656C40.5781 24.1172 44.4062 23.543 49.0957 23.543C53.7852 23.543 57.6133 24.1172 61.0586 25.1699C64.0254 22.4902 69.2891 20.4805 73.1172 20.959C74.457 23.543 74.6484 30.2422 73.4043 33.4961C76.4668 37.1328 78.0937 42.0137 78.0937 46.9902C78.0937 58.7617 69.1934 67.6621 56.3691 69.2891C59.623 71.3945 61.8242 75.9883 61.8242 81.252L61.8242 91.2051C61.8242 94.0762 64.2168 95.7031 67.0879 94.5547C84.4102 87.9512 98 70.6289 98 49.1914C98 22.1074 75.9883 6.69539e-07 48.9043 4.309e-07C21.8203 1.92261e-07 -1.9479e-07 22.1074 -4.3343e-07 49.1914C-6.20631e-07 70.4375 13.4941 88.0469 31.6777 94.6504C34.2617 95.6074 36.75 93.8848 36.75 91.3008L36.75 83.6445C35.4102 84.2188 33.6875 84.6016 32.1562 84.6016C25.8398 84.6016 22.1074 81.1563 19.4277 74.7441C18.375 72.1602 17.2266 70.6289 15.0254 70.3418C13.877 70.2461 13.4941 69.7676 13.4941 69.1934C13.4941 68.0449 15.4082 67.1836 17.3223 67.1836C20.0977 67.1836 22.4902 68.9063 24.9785 72.4473C26.8926 75.2227 28.9023 76.4668 31.2949 76.4668C33.6875 76.4668 35.2187 75.6055 37.4199 73.4043C39.0469 71.7773 40.291 70.3418 41.4395 69.3848Z" fill="white"/></g><defs><clipPath id="clip0_730_27136"><rect width="98" height="96" fill="white"/></clipPath></defs></svg>`,
    bigPlay: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="opacity:1;width:40px;height:40px;"><path fill="none" d="M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z"/></svg>`,
    backward: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="opacity:1;"><path d="M12 6a2 2 0 0 0-3.414-1.414l-6 6a2 2 0 0 0 0 2.828l6 6A2 2 0 0 0 12 18z"/><path d="M22 6a2 2 0 0 0-3.414-1.414l-6 6a2 2 0 0 0 0 2.828l6 6A2 2 0 0 0 22 18z"/></svg>`,
    forward: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="opacity:1;"><path d="M12 6a2 2 0 0 1 3.414-1.414l6 6a2 2 0 0 1 0 2.828l-6 6A2 2 0 0 1 12 18z"/><path d="M2 6a2 2 0 0 1 3.414-1.414l6 6a2 2 0 0 1 0 2.828l-6 6A2 2 0 0 1 2 18z"/></svg>`,
    volumeHigh: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="opacity:1;"><path fill="none" d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298zM16 9a5 5 0 0 1 0 6m3.364 3.364a9 9 0 0 0 0-12.728"/></svg>`,
    volumeMedium: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="opacity:1;"><path fill="none" d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298zM16 9a5 5 0 0 1 0 6"/></svg>`,
    volumeLow: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="opacity:1;"><path fill="none" d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z"/></svg>`,
    volumeMute: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="opacity:1;"><path fill="none" d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298zM22 9l-6 6m0-6l6 6"/></svg>`
};

function getResumeKey(channelSlug, videoSlug) {
    return `kick_unlocker_resume:${channelSlug}:${videoSlug}`;
}

function getPlayerSettingsKey(channelSlug, videoSlug) {
    return `kick_unlocker_settings:${channelSlug}:${videoSlug}`;
}

function loadPlayerSettings(settingsKey) {
    try {
        const raw = localStorage.getItem(settingsKey);
        return raw ? JSON.parse(raw) : {};
    } catch (e) {
        return {};
    }
}

function savePlayerSettings(settingsKey, partialSettings) {
    const currentSettings = loadPlayerSettings(settingsKey);
    localStorage.setItem(settingsKey, JSON.stringify({
        ...currentSettings,
        ...partialSettings
    }));
}

function normalizeVersion(version) {
    return String(version || '')
        .trim()
        .replace(/^v/i, '')
        .split(/[^0-9]+/)
        .filter(Boolean)
        .map((part) => parseInt(part, 10));
}

function isVersionGreater(candidateVersion, currentVersion) {
    const candidateParts = normalizeVersion(candidateVersion);
    const currentParts = normalizeVersion(currentVersion);
    const maxLength = Math.max(candidateParts.length, currentParts.length);

    for (let index = 0; index < maxLength; index++) {
        const candidate = candidateParts[index] || 0;
        const current = currentParts[index] || 0;
        if (candidate > current) return true;
        if (candidate < current) return false;
    }

    return false;
}

function getLatestReleaseInfo() {
    if (latestReleasePromise) return latestReleasePromise;

    latestReleasePromise = new Promise((resolve) => {
        chrome.runtime.sendMessage({ action: 'GET_LATEST_RELEASE' }, (response) => {
            if (chrome.runtime.lastError) {
                resolve(null);
                return;
            }

            const release = response?.release;
            const currentVersion = chrome.runtime.getManifest().version;

            if (release?.tagName && release?.htmlUrl && isVersionGreater(release.tagName, currentVersion)) {
                resolve(release);
                return;
            }

            resolve(null);
        });
    });

    return latestReleasePromise;
}

function isAllowedJsonUrl(url) {
    try {
        const u = new URL(url);
        if (u.protocol !== 'https:') return false;
        return ['kick.com', 'rid.feeltheheat.tech', 'api.github.com'].some(
            (h) => u.hostname === h || u.hostname.endsWith('.' + h)
        );
    } catch (e) {
        return false;
    }
}

async function fetchJson(url) {
    if (!isAllowedJsonUrl(url)) {
        console.warn("[Kick Unlocker] blocked non-allowlisted fetch:", url);
        return null;
    }
    // 1. Try background service worker first
    try {
        const bgData = await new Promise((resolve) => {
            const timeout = setTimeout(() => resolve(undefined), 3000);
            chrome.runtime.sendMessage({ action: "FETCH_JSON", url: url }, (response) => {
                clearTimeout(timeout);
                if (chrome.runtime.lastError || !response) resolve(undefined);
                else resolve(response.data);
            });
        });
        if (bgData !== undefined && bgData !== null) {
            return bgData;
        }
    } catch (e) {}

    // 2. Direct fetch fallback from page
    try {
        const res = await fetch(url, {
            headers: { 'Accept': 'application/json, text/plain, */*' }
        });
        if (res.ok) {
            return await res.json();
        }
    } catch (e) {}

    return null;
}

// Web-API thumbnails (web.kick.com/api/v1/videos/...) carry no IVS path.
// Legacy thumbnails do: full IVS paths or images.kick.com/video_thumbnails/<cid>/<vid>/.
function bindGlobalPlayerListeners() {
    if (globalPlayerListenersBound) return;

    document.addEventListener('click', (event) => {
        const qualWrap = activePlayerUi?.qualWrap;
        if (qualWrap && qualWrap.isConnected && !qualWrap.contains(event.target)) {
            qualWrap.classList.remove('open');
        }
        const speedWrap = activePlayerUi?.speedWrap;
        if (speedWrap && speedWrap.isConnected && !speedWrap.contains(event.target)) {
            speedWrap.classList.remove('open');
        }
    });

    document.addEventListener('keydown', (event) => {
        const playerUi = activePlayerUi;
        const videoElement = playerUi?.vid;
        if (!videoElement || !videoElement.isConnected || !isFinite(videoElement.duration)) return;

        const target = event.target;
        const tagName = target?.tagName;
        if (target?.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(tagName)) return;

        const key = event.key;

        if (key === ' ' || key === 'k' || key === 'K') {
            event.preventDefault();
            playerUi.togglePlay?.();
        } else if (key === 'f' || key === 'F') {
            event.preventDefault();
            playerUi.toggleFullscreen?.();
        } else if (key === 't' || key === 'T') {
            event.preventDefault();
            playerUi.toggleTheatre?.();
        } else if (key === 'm' || key === 'M') {
            event.preventDefault();
            playerUi.toggleMute?.();
        } else if (key === 'ArrowRight') {
            event.preventDefault();
            videoElement.currentTime = Math.min(videoElement.currentTime + 5, videoElement.duration);
            playerUi.showSeekIndicator('forward');
        } else if (key === 'ArrowLeft') {
            event.preventDefault();
            videoElement.currentTime = Math.max(videoElement.currentTime - 5, 0);
            playerUi.showSeekIndicator('backward');
        } else if (key === 'l' || key === 'L') {
            event.preventDefault();
            videoElement.currentTime = Math.min(videoElement.currentTime + 10, videoElement.duration);
            playerUi.showSeekIndicator('forward');
        } else if (key === 'j' || key === 'J') {
            event.preventDefault();
            videoElement.currentTime = Math.max(videoElement.currentTime - 10, 0);
            playerUi.showSeekIndicator('backward');
        } else if (key === 'ArrowUp') {
            event.preventDefault();
            playerUi.applyVolume?.(Math.min(1, videoElement.volume + 0.1));
        } else if (key === 'ArrowDown') {
            event.preventDefault();
            playerUi.applyVolume?.(Math.max(0, videoElement.volume - 0.1));
        } else if (key >= '0' && key <= '9') {
            event.preventDefault();
            const pct = parseInt(key, 10) / 10;
            videoElement.currentTime = pct * videoElement.duration;
        }
    });

    globalPlayerListenersBound = true;
}

// Native Kick badge SVGs (broadcaster/staff are approximations)
const KICK_BADGE_SVGS = {
    broadcaster: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" width="19" height="19" fill="#eb0400"><path d="M2 5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5zm14 1.5v7l3.5 2V4.5L16 6.5z"/></svg>',
    og: "<svg width=\"19\" height=\"19\" viewBox=\"0 0 20 20\" xmlns=\"http://www.w3.org/2000/svg\" fill=\"none\"><path fill=\"#fff\" d=\"M13.84 10.71v6.04q0 .18.12.28.12.09.37.08h.46V19h-1.5q-1.59 0-2.26-.56a2 2 0 0 1-.65-1.47V10.5q0-.91.65-1.48.67-.55 2.25-.55h1.59v1.88h-.54q-.26 0-.37.1-.12.09-.12.26M19 13.18V15h-4.45v-1.82zm-3.46-1.1V10.7q0-.17-.12-.26-.12-.1-.38-.1h-.53V8.47h1.58q1.59 0 2.24.55.67.57.67 1.48v1.58zm0 4.67v-2.31H19v2.53q0 .9-.67 1.47-.65.56-2.24.56h-1.5v-1.89h.45q.27 0 .38-.08a.3.3 0 0 0 .12-.28\"></path><path fill=\"url(#kb-og-0)\" d=\"M13.84 10.71v6.04q0 .18.12.28.12.09.37.08h.46V19h-1.5q-1.59 0-2.26-.56a2 2 0 0 1-.65-1.47V10.5q0-.91.65-1.48.67-.55 2.25-.55h1.59v1.88h-.54q-.26 0-.37.1-.12.09-.12.26M19 13.18V15h-4.45v-1.82zm-3.46-1.1V10.7q0-.17-.12-.26-.12-.1-.38-.1h-.53V8.47h1.58q1.59 0 2.24.55.67.57.67 1.48v1.58zm0 4.67v-2.31H19v2.53q0 .9-.67 1.47-.65.56-2.24.56h-1.5v-1.89h.45q.27 0 .38-.08a.3.3 0 0 0 .12-.28\"></path><path fill=\"#00fff2\" d=\"M13.84 3.25v6.04q0 .17.12.27.12.09.37.09h.46v1.88h-1.5q-1.59 0-2.26-.55a2 2 0 0 1-.65-1.48V3.03q0-.9.65-1.47Q11.7 1 13.28 1h1.59v1.89h-.54q-.26 0-.37.1-.12.08-.12.26M19 5.7v1.82h-4.45V5.71zm-3.46-1.1V3.25q0-.18-.12-.26-.12-.1-.38-.1h-.53V1h1.58q1.59 0 2.24.56.67.55.67 1.47v1.58zm0 4.68V6.97H19V9.5q0 .91-.67 1.48-.66.55-2.24.55h-1.5V9.65h.45q.26 0 .38-.09a.3.3 0 0 0 .12-.27\"></path><path fill=\"#fff\" d=\"M6.28 5.4v-2q0-.18-.12-.26-.12-.1-.37-.1h-.66V1h1.7q1.59 0 2.24.56.67.55.67 1.47V5.4zm0 3.72V5.18h3.46V9.5q0 .91-.67 1.48-.65.55-2.24.55h-1.7V9.48h.66q.26 0 .37-.08a.3.3 0 0 0 .12-.28m-1.82-5.7V5.4H1V3.03q0-.9.65-1.47Q2.32 1 3.91 1h1.7v2.05h-.65q-.26 0-.38.1-.12.08-.12.26m0 1.76v3.94q0 .19.12.28t.38.08h.65v2.05H3.9q-1.58 0-2.26-.55A2 2 0 0 1 1 9.5V5.18z\"></path><path fill=\"url(#kb-og-1)\" d=\"M6.28 5.4v-2q0-.18-.12-.26-.12-.1-.37-.1h-.66V1h1.7q1.59 0 2.24.56.67.55.67 1.47V5.4zm0 3.72V5.18h3.46V9.5q0 .91-.67 1.48-.65.55-2.24.55h-1.7V9.48h.66q.26 0 .37-.08a.3.3 0 0 0 .12-.28m-1.82-5.7V5.4H1V3.03q0-.9.65-1.47Q2.32 1 3.91 1h1.7v2.05h-.65q-.26 0-.38.1-.12.08-.12.26m0 1.76v3.94q0 .19.12.28t.38.08h.65v2.05H3.9q-1.58 0-2.26-.55A2 2 0 0 1 1 9.5V5.18z\"></path><path fill=\"#00fff2\" d=\"M6.28 12.86v-1.98q0-.18-.12-.26-.12-.1-.37-.1h-.66V8.47h1.7q1.59 0 2.24.55.67.57.67 1.48v2.36zm0 3.73v-3.94h3.46v4.32q0 .9-.67 1.47-.65.56-2.24.56h-1.7v-2.05h.66q.26 0 .37-.08a.3.3 0 0 0 .12-.28m-1.82-5.71v1.98H1V10.5q0-.91.65-1.48.67-.55 2.26-.55h1.7v2.05h-.65q-.26 0-.38.1-.12.08-.12.26m0 1.77v3.94q0 .18.12.28.12.08.38.08h.65V19H3.9q-1.58 0-2.26-.56A2 2 0 0 1 1 16.97v-4.32z\"></path><defs><linearGradient id=\"kb-og-0\" x1=\"9.56\" x2=\"9.93\" y1=\"-11.09\" y2=\"19\" gradientUnits=\"userSpaceOnUse\"><stop stop-color=\"#00fff2\"></stop><stop offset=\"1\" stop-color=\"#006399\"></stop></linearGradient><linearGradient id=\"kb-og-1\" x1=\"10\" x2=\"10.11\" y1=\"1\" y2=\"32.3\" gradientUnits=\"userSpaceOnUse\"><stop stop-color=\"#00fff2\"></stop><stop offset=\"1\" stop-color=\"#006399\"></stop></linearGradient></defs></svg>",
    staff: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" width="19" height="19" fill="#53fc18"><path d="M10 6.5A3.5 3.5 0 0 0 6.5 10 3.5 3.5 0 0 0 10 13.5a3.5 3.5 0 0 0 3.5-3.5A3.5 3.5 0 0 0 10 6.5zm7 3.5c0-.3 0-.6-.1-.9l1.9-1.5c.2-.1.2-.3.1-.5l-1.8-3c-.1-.2-.3-.3-.5-.2L14.3 5c-.4-.3-.9-.6-1.4-.8L12.5 2c0-.2-.2-.3-.4-.3h-4c-.2 0-.4.1-.4.3l-.4 2.2c-.5.2-1 .5-1.4.8L3.5 3.9c-.2-.1-.4 0-.5.2l-2 3c-.1.2-.1.4.1.5L3 9.1c-.1.3-.1.6-.1.9 0 .3 0 .6.1.9L1 12.4c-.2.1-.2.3-.1.5l1.8 3c.1.2.3.3.5.2l2.3-.9c.4.3.9.6 1.4.8l.4 2.2c0 .2.2.3.4.3h4c.2 0 .4-.1.4-.3l.4-2.2c.5-.2 1-.5 1.4-.8l2.3.9c.2.1.4 0 .5-.2l1.8-3c.1-.2.1-.4-.1-.5L17 10.9c.1-.3.1-.6.1-.9z"/></svg>',
    founder: "<svg width=\"19\" height=\"19\" viewBox=\"0 0 20 20\" xmlns=\"http://www.w3.org/2000/svg\" fill=\"none\"><path fill=\"url(#kb-founder-0)\" d=\"M10 19a9 9 0 1 0 0-18 9 9 0 0 0 0 18\"></path><path fill=\"url(#kb-founder-1)\" d=\"M10 19a9 9 0 1 0 0-18 9 9 0 0 0 0 18\"></path><path fill=\"#feb635\" d=\"M10 17.33a7.33 7.33 0 1 0 0-14.66 7.33 7.33 0 0 0 0 14.66\"></path><path fill=\"url(#kb-founder-2)\" d=\"M10 17.33a7.33 7.33 0 1 0 0-14.66 7.33 7.33 0 0 0 0 14.66\"></path><path fill=\"#000\" fill-opacity=\".05\" d=\"M17.33 10a7.34 7.34 0 0 1-10.95 6.37 7.34 7.34 0 0 0 6.9-12.93A7.3 7.3 0 0 1 17.32 10M10.5 3.01c1.44 0 2.8.42 3.92 1.14A7.33 7.33 0 1 0 6.1 16.21 7.32 7.32 0 0 1 10.5 3\"></path><path fill=\"#000\" fill-opacity=\".8\" d=\"M11.46 6.32v8.18H9.24V8.36h-.05L7.4 9.43V7.55l2.02-1.23z\"></path><defs><linearGradient id=\"kb-founder-0\" x1=\"9.86\" x2=\"10.14\" y1=\"-1.51\" y2=\"21.64\" gradientUnits=\"userSpaceOnUse\"><stop stop-color=\"#ffc900\"></stop><stop offset=\".99\" stop-color=\"#ff9500\"></stop></linearGradient><linearGradient id=\"kb-founder-1\" x1=\"10\" x2=\"10\" y1=\"1\" y2=\"19\" gradientUnits=\"userSpaceOnUse\"><stop stop-color=\"#fff\" stop-opacity=\".3\"></stop><stop offset=\"1\" stop-color=\"#fff\" stop-opacity=\".15\"></stop></linearGradient><linearGradient id=\"kb-founder-2\" x1=\"9.86\" x2=\"10.14\" y1=\"-1.51\" y2=\"21.64\" gradientUnits=\"userSpaceOnUse\"><stop stop-color=\"#ffc900\"></stop><stop offset=\".99\" stop-color=\"#ff9500\"></stop></linearGradient></defs></svg>",
    moderator: "<svg width=\"19\" height=\"19\" viewBox=\"0 0 20 20\" xmlns=\"http://www.w3.org/2000/svg\" fill=\"none\"><path fill=\"url(#kb-mod-0)\" fill-rule=\"evenodd\" d=\"M17.88 1C18.5 1 19 1.5 19 2.13v15.75c0 .62-.5 1.12-1.12 1.12H2.13C1.5 19 1 18.5 1 17.88V2.13C1 1.5 1.5 1 2.13 1zm-7.76 1.68a.56.56 0 0 0-.8 0L5.7 6.31a.56.56 0 0 0 0 .8l.98.97c.22.21.57.21.8 0l.04-.05 1.32 1.33-5.83 5.83a1.25 1.25 0 0 0 1.77 1.77l5.83-5.84 1.33 1.33-.05.04a.56.56 0 0 0 0 .8l.97.97c.22.22.58.22.8 0l3.62-3.62a.56.56 0 0 0 0-.8l-.97-.97a.56.56 0 0 0-.8 0l-.04.04-1.32-1.32a1.25 1.25 0 0 0-1.77-1.77L11.05 4.5l.05-.05a.56.56 0 0 0 0-.8z\" clip-rule=\"evenodd\"></path><path fill=\"url(#kb-mod-1)\" fill-rule=\"evenodd\" d=\"M17.88 1C18.5 1 19 1.5 19 2.13v15.75c0 .62-.5 1.12-1.12 1.12H2.13C1.5 19 1 18.5 1 17.88V2.13C1 1.5 1.5 1 2.13 1zm-7.76 1.68a.56.56 0 0 0-.8 0L5.7 6.31a.56.56 0 0 0 0 .8l.98.97c.22.21.57.21.8 0l.04-.05 1.32 1.33-5.83 5.83a1.25 1.25 0 0 0 1.77 1.77l5.83-5.84 1.33 1.33-.05.04a.56.56 0 0 0 0 .8l.97.97c.22.22.58.22.8 0l3.62-3.62a.56.56 0 0 0 0-.8l-.97-.97a.56.56 0 0 0-.8 0l-.04.04-1.32-1.32a1.25 1.25 0 0 0-1.77-1.77L11.05 4.5l.05-.05a.56.56 0 0 0 0-.8z\" clip-rule=\"evenodd\"></path><path fill=\"url(#kb-mod-2)\" fill-rule=\"evenodd\" d=\"M17.88 1C18.5 1 19 1.5 19 2.13v15.75c0 .62-.5 1.12-1.12 1.12H2.13C1.5 19 1 18.5 1 17.88V2.13C1 1.5 1.5 1 2.13 1zm-7.76 1.68a.56.56 0 0 0-.8 0L5.7 6.31a.56.56 0 0 0 0 .8l.98.97c.22.21.57.21.8 0l.04-.05 1.32 1.33-5.83 5.83a1.25 1.25 0 0 0 1.77 1.77l5.83-5.84 1.33 1.33-.05.04a.56.56 0 0 0 0 .8l.97.97c.22.22.58.22.8 0l3.62-3.62a.56.56 0 0 0 0-.8l-.97-.97a.56.56 0 0 0-.8 0l-.04.04-1.32-1.32a1.25 1.25 0 0 0-1.77-1.77L11.05 4.5l.05-.05a.56.56 0 0 0 0-.8z\" clip-rule=\"evenodd\"></path><defs><linearGradient id=\"kb-mod-0\" x1=\"11.58\" x2=\"2.62\" y1=\"-6.16\" y2=\"23\" gradientUnits=\"userSpaceOnUse\"><stop stop-color=\"#ff6a4a\"></stop><stop offset=\"1\" stop-color=\"#c70c00\"></stop></linearGradient><linearGradient id=\"kb-mod-1\" x1=\"9.86\" x2=\"10.18\" y1=\"-1.68\" y2=\"22.98\" gradientUnits=\"userSpaceOnUse\"><stop stop-color=\"#ffc900\"></stop><stop offset=\".99\" stop-color=\"#ff9500\"></stop></linearGradient><linearGradient id=\"kb-mod-2\" x1=\"-7.41\" x2=\"19\" y1=\"27.41\" y2=\"1\" gradientUnits=\"userSpaceOnUse\"><stop stop-color=\"#0095ff\"></stop><stop offset=\".99\" stop-color=\"#00c7ff\"></stop></linearGradient></defs></svg>",
    verified: "<svg width=\"19\" height=\"19\" viewBox=\"0 0 20 20\" xmlns=\"http://www.w3.org/2000/svg\" fill=\"none\"><path fill=\"url(#kb-ver-0)\" fill-rule=\"evenodd\" d=\"M9.15 1.43c.48-.57 1.18-.57 1.64 0l1.26 1.58c.1.1.18.14.33.1q.97-.29 1.96-.54c.7-.18 1.27.23 1.3.95q.09 1 .11 2.03 0 .22.19.27l1.86.7c.74.27.97.91.54 1.58l-1.1 1.67c-.08.13-.08.2 0 .33l1.12 1.72c.4.6.18 1.26-.48 1.6q-.94.38-1.88.72c-.12.04-.2.1-.2.27l-.11 2.07c-.02.7-.6 1.11-1.28.93l-1.99-.54c-.14-.04-.2 0-.29.1l-1.28 1.6c-.46.57-1.14.57-1.62 0l-1.28-1.6q-.1-.17-.29-.1c-.64.18-1.28.33-1.92.54-.8.25-1.39-.35-1.39-1.02 0-.66-.08-1.3-.1-1.96q.02-.22-.19-.27l-1.94-.75a.98.98 0 0 1-.5-1.47q.55-.89 1.14-1.75c.08-.15.08-.23 0-.36L1.64 8.12c-.4-.6-.18-1.24.48-1.51l1.92-.75c.13-.06.19-.12.19-.27q.03-1.04.1-2.07c.04-.74.58-1.1 1.47-.89l1.74.48q.23.08.37-.12zm5.36 5a1.4 1.4 0 0 0-1.98.09l-4.17 4.54-1.3-1.3a1.4 1.4 0 0 0-2.09 1.88l.1.1L7.4 14.1a1.4 1.4 0 0 0 2.03-.05l5.16-5.62a1.4 1.4 0 0 0-.09-1.99\" clip-rule=\"evenodd\"></path><defs><linearGradient id=\"kb-ver-0\" x1=\"5.58\" x2=\"14.78\" y1=\"19.2\" y2=\"1.51\" gradientUnits=\"userSpaceOnUse\"><stop stop-color=\"#1eff00\"></stop><stop offset=\".99\" stop-color=\"#00ff8c\"></stop></linearGradient></defs></svg>",
    vip: "<svg width=\"19\" height=\"19\" viewBox=\"0 0 20 20\" xmlns=\"http://www.w3.org/2000/svg\" fill=\"none\"><path fill=\"url(#kb-vip-0)\" fill-rule=\"evenodd\" d=\"M17.88 1C18.5 1 19 1.5 19 2.13v15.75c0 .62-.5 1.12-1.12 1.12H2.13C1.5 19 1 18.5 1 17.88V2.13C1 1.5 1.5 1 2.13 1zm-7.9 2.81a.6.6 0 0 0-.53.32L6.53 9.45 3 7.69a.6.6 0 0 0-.64.07.6.6 0 0 0-.22.62l1.44 6.75q.04.22.21.36a.6.6 0 0 0 .4.13h11.58a.6.6 0 0 0 .38-.13.6.6 0 0 0 .22-.36l1.49-6.75a.6.6 0 0 0-.22-.64.6.6 0 0 0-.65-.06l-3.56 1.77-2.92-5.32a1 1 0 0 0-.23-.23 1 1 0 0 0-.3-.09\" clip-rule=\"evenodd\"></path><path fill=\"url(#kb-vip-1)\" fill-rule=\"evenodd\" d=\"M17.88 1C18.5 1 19 1.5 19 2.13v15.75c0 .62-.5 1.12-1.12 1.12H2.13C1.5 19 1 18.5 1 17.88V2.13C1 1.5 1.5 1 2.13 1zm-7.9 2.81a.6.6 0 0 0-.53.32L6.53 9.45 3 7.69a.6.6 0 0 0-.64.07.6.6 0 0 0-.22.62l1.44 6.75q.04.22.21.36a.6.6 0 0 0 .4.13h11.58a.6.6 0 0 0 .38-.13.6.6 0 0 0 .22-.36l1.49-6.75a.6.6 0 0 0-.22-.64.6.6 0 0 0-.65-.06l-3.56 1.77-2.92-5.32a1 1 0 0 0-.23-.23 1 1 0 0 0-.3-.09\" clip-rule=\"evenodd\"></path><defs><linearGradient id=\"kb-vip-0\" x1=\"11.58\" x2=\"2.62\" y1=\"-6.16\" y2=\"23\" gradientUnits=\"userSpaceOnUse\"><stop stop-color=\"#ff6a4a\"></stop><stop offset=\"1\" stop-color=\"#c70c00\"></stop></linearGradient><linearGradient id=\"kb-vip-1\" x1=\"9.86\" x2=\"10.18\" y1=\"-1.68\" y2=\"22.98\" gradientUnits=\"userSpaceOnUse\"><stop stop-color=\"#ffc900\"></stop><stop offset=\".99\" stop-color=\"#ff9500\"></stop></linearGradient></defs></svg>",
};

// Gift tiers by threshold; missing tiers fall back to the nearest lower one
const KICK_GIFT_BADGES = {
    1: "<svg width=\"19\" height=\"19\" style=\"transform:scale(1.125)\" viewBox=\"0 0 20 20\" xmlns=\"http://www.w3.org/2000/svg\" fill=\"none\"><path fill=\"#53fc18\" d=\"m13.57 6.2 2.05-3.09h-4.5L10 4.8 8.88 3.1h-4.5l2.05 3.1H3.25v3.14h13.5V6.2zm2.1 5.4H4.32v5.29h11.35z\"></path><path fill=\"#32970e\" d=\"M15.67 9.35H4.32v2.25h11.35z\"></path></svg>",
    5: "<svg width=\"19\" height=\"19\" style=\"transform:scale(1.125)\" viewBox=\"0 0 20 20\" xmlns=\"http://www.w3.org/2000/svg\" fill=\"none\"><path fill=\"#2efad1\" d=\"m13.57 6.2 2.05-3.1h-4.5L10 4.8 8.88 3.1h-4.5l2.05 3.1H3.25v3.15h13.5V6.2zm2.1 5.4H4.32v5.3h11.35z\"></path><path fill=\"#00a18d\" d=\"M15.67 9.35H4.32v2.25h11.35z\"></path></svg>",
    10: "<svg width=\"19\" height=\"19\" style=\"transform:scale(1.125)\" viewBox=\"0 0 20 20\" xmlns=\"http://www.w3.org/2000/svg\" fill=\"none\"><path fill=\"#deb2ff\" d=\"m13.57 6.2 2.05-3.1h-4.5L10 4.8 8.88 3.1h-4.5l2.05 3.1H3.25v3.15h13.5V6.2zm2.1 5.4H4.32v5.3h11.35z\"></path><path fill=\"#bc66ff\" d=\"M15.67 9.35H4.32v2.25h11.35z\"></path></svg>",
    25: "<svg width=\"19\" height=\"19\" style=\"transform:scale(1.125)\" viewBox=\"0 0 20 20\" xmlns=\"http://www.w3.org/2000/svg\" fill=\"none\"><path fill=\"#fbcfd8\" d=\"m13.57 6.2 2.05-3.1h-4.5L10 4.8 8.88 3.1h-4.5l2.05 3.1H3.25v3.15h13.5V6.2zm2.1 5.4H4.32v5.3h11.35z\"></path><path fill=\"#f2708a\" d=\"M15.67 9.35H4.32v2.25h11.35z\"></path></svg>",
    50: "<svg width=\"19\" height=\"19\" style=\"transform:scale(1.125)\" viewBox=\"0 0 20 20\" xmlns=\"http://www.w3.org/2000/svg\" fill=\"none\"><path fill=\"#ffd899\" d=\"m13.57 6.2 2.05-3.1h-4.5L10 4.8 8.88 3.1h-4.5l2.05 3.1H3.25v3.15h13.5V6.2zm2.1 5.4H4.32v5.3h11.35z\"></path><path fill=\"#ff9d00\" d=\"M15.67 9.35H4.32v2.25h11.35z\"></path></svg>",
    100: "<svg width=\"19\" height=\"19\" style=\"transform:scale(1.125)\" viewBox=\"0 0 20 20\" xmlns=\"http://www.w3.org/2000/svg\" fill=\"none\"><path fill=\"#ddfed1\" d=\"M17.88 6.63H2.13v10.12h15.75z\"></path><path fill=\"#53fc18\" d=\"M7.75 6.63H6.63L4.38 3.25h4.5L10 4.94l1.13-1.69h4.5l-2.26 3.38h-1.12v10.12h-4.5z\"></path></svg>",
    150: "<svg width=\"19\" height=\"19\" style=\"transform:scale(1.125)\" viewBox=\"0 0 20 20\" xmlns=\"http://www.w3.org/2000/svg\" fill=\"none\"><path fill=\"#93ebe0\" d=\"M17.88 6.63H2.13v10.12h15.75z\"></path><path fill=\"#00ccb3\" d=\"M7.75 6.63H6.63L4.38 3.25h4.5L10 4.94l1.13-1.69h4.5l-2.26 3.38h-1.12v10.12h-4.5z\"></path></svg>",
};

function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, (c) => (
        { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    ));
}

class ChatController {
    constructor(channelId, videoStartTime, container, channelSlug = null) {
        this.channelId = channelId;
        this.channelSlug = channelSlug;
        this.videoStartTime = (videoStartTime && isFinite(videoStartTime.getTime())) ? videoStartTime : new Date();
        this.container = container;
        this.messages = [];
        this.messageIds = new Set();
        this.videoElement = null;
        this.activeSessionId = 0;
        this.worker = null;
        this.usingWorker = false;
        this.visibilityHandler = null;
        this.channelSubBadges = [];
        this.winMin = null;
        this.winMax = null;
        this.fetching = false;
        this.lastRenderedMsgId = null;
        this._loop = null;
    }

    destroy() {
        this.activeSessionId = -1;
        this.messages = [];
        this.messageIds.clear();
        if (this._loop) { clearInterval(this._loop); this._loop = null; }
        if (this.worker) {
            try { this.worker.postMessage({ type: 'stop' }); } catch (e) {}
            try { this.worker.terminate(); } catch (e) {}
            this.worker = null;
        }
        if (this.visibilityHandler) {
            document.removeEventListener('visibilitychange', this.visibilityHandler);
            this.visibilityHandler = null;
        }
        if (this.container) this.container.innerHTML = '';
    }

    init(initialVideoElement = null) {
        if (this.container) {
            this.container.innerHTML = `
                <div style="height:100%;display:flex;flex-direction:column;font-family:Inter,sans-serif;">
                    <div id="kick-unlocker-chat-list" style="flex:1;overflow-y:auto;padding:10px;font-size:13px;color:#fff;">
                        <br><div style="text-align:center;color:#888;">Connecting...</div>
                    </div>
                </div>`;
            this.chatList = this.container.querySelector('#kick-unlocker-chat-list');
        }
        if (initialVideoElement) this.connectVideo(initialVideoElement);
        this._loadChannelBadges();
        this._startFetching();
    }

    async _loadChannelBadges() {
        const seg = location.pathname.split('/').filter(Boolean)[0];
        const slug = this.channelSlug || (seg && seg !== 'video' && seg !== 'videos' ? seg : null);
        const urls = [];
        if (slug) {
            const enc = encodeURIComponent(slug);
            urls.push('https://kick.com/api/v2/channels/' + enc);
            urls.push('https://kick.com/api/v1/channels/' + enc);
            urls.push('https://web.kick.com/api/v1/channels/' + enc);
        }
        if (Number.isInteger(this.channelId) && this.channelId > 0) {
            urls.push('https://kick.com/api/v2/channels/' + this.channelId);
        }
        for (const url of urls) {
            try {
                const res = await fetch(url, { headers: { 'Accept': 'application/json' } });
                if (!res.ok) continue;
                const d = await res.json();
                if (Array.isArray(d?.subscriber_badges) && d.subscriber_badges.length) {
                    this.channelSubBadges = d.subscriber_badges;
                    this.lastRenderedMsgId = null;
                    if (this.videoElement) this.updateUI(this.videoElement.currentTime);
                    return;
                }
            } catch (e) {}
        }
    }

    _hasChannel() {
        return Number.isInteger(this.channelId) && this.channelId > 0;
    }

    _startFetching() {
        if (!this._hasChannel()) {
            if (this.chatList) {
                this.chatList.innerHTML = '<br><div style="text-align:center;color:#888;">Chat unavailable for this video.</div>';
            }
            return;
        }
        this.usingWorker = false;
        this._startMainLoop();
    }

    _postInit(sessionId) {
        if (!this.worker) return;
        this.worker.postMessage({
            type: 'init',
            channelId: this.channelId,
            videoStartTimeMs: this.videoStartTime.getTime(),
            currentTimeMs: this.videoElement ? this.videoElement.currentTime * 1000 : 0,
            sessionId
        });
    }

    _trySpawnWorker() {
        try {
            const workerCode = `
let sessionId = 0;
let channelId = null;
let videoStartTimeMs = 0;
let currentTimeMs = 0;
let running = false;
let fetching = false;
let winMin = null, winMax = null;
let lastRxCurrentTimeMs = 0, lastRxWallClockMs = 0;
let tickTimer = null;

function est() {
    return lastRxWallClockMs ? lastRxCurrentTimeMs + (Date.now() - lastRxWallClockMs) : currentTimeMs;
}

async function safeFetch(url) {
    try {
        const r = await fetch(url, { headers: { 'Accept': 'application/json, text/plain, */*' } });
        if (r.ok) return await r.json();
    } catch (e) {}
    return null;
}

async function fillWindow() {
    if (fetching || !running) return;
    const t = videoStartTimeMs + est();
    if (winMin !== null && t >= winMin && t <= winMax - 5000) return;
    fetching = true;
    const mySid = sessionId;
    try {
        const end = t + 90000;
        let cur = Math.floor(end * 1000);
        let pages = 0;
        let newMin = t, newMax = end;
        const out = [];
        while (pages < 8 && sessionId === mySid) {
            const data = await safeFetch('https://kick.com/api/v2/channels/' + channelId + '/messages?cursor=' + cur);
            if (!data) break;
            const msgs = data.messages || (data.data && data.data.messages) || [];
            if (!msgs.length) break;
            out.push(...msgs);
            const times = msgs.map(function (m) { return Date.parse(m.created_at); }).filter(Number.isFinite);
            if (times.length) newMin = Math.min(newMin, Math.min.apply(null, times));
            const next = data.cursor || (data.data && data.data.cursor) || data.next_cursor;
            if (!next) break;
            cur = next;
            pages++;
            if (times.length && Math.min.apply(null, times) <= t) break;
            await new Promise(function (r) { setTimeout(r, 120); });
        }
        if (sessionId !== mySid) return;
        winMin = newMin; winMax = newMax;
        if (out.length) self.postMessage({ type: 'messages', msgs: out });
    } finally {
        fetching = false;
    }
}

self.onmessage = function (e) {
    const d = e.data;
    if (d.type === 'init' || d.type === 'seek') {
        channelId = d.channelId;
        videoStartTimeMs = d.videoStartTimeMs;
        currentTimeMs = d.currentTimeMs || 0;
        lastRxCurrentTimeMs = currentTimeMs;
        lastRxWallClockMs = Date.now();
        sessionId = d.sessionId;
        running = true;
        winMin = null; winMax = null;
        clearInterval(tickTimer);
        tickTimer = setInterval(function () {
            if (!running) return;
            self.postMessage({ type: 'tick' });
            fillWindow();
        }, 1000);
        fillWindow();
    } else if (d.type === 'updateTime') {
        currentTimeMs = d.currentTimeMs;
        lastRxCurrentTimeMs = d.currentTimeMs;
        lastRxWallClockMs = Date.now();
    } else if (d.type === 'stop') {
        running = false;
        clearInterval(tickTimer);
        tickTimer = null;
    }
};
`;
            this.worker = new Worker(URL.createObjectURL(new Blob([workerCode], { type: 'application/javascript' })));
            this.worker.onmessage = (e) => {
                const d = e.data;
                if (d.type === 'tick') {
                    if (this.videoElement) {
                        this.updateUI(this.videoElement.currentTime);
                        try { this.worker.postMessage({ type: 'updateTime', currentTimeMs: this.videoElement.currentTime * 1000 }); } catch (_) {}
                    }
                } else if (d.type === 'messages') {
                    this._ingest(d.msgs);
                    if (this.videoElement) this.updateUI(this.videoElement.currentTime);
                }
            };
            this.worker.onerror = () => {
                try { this.worker.terminate(); } catch (_) {}
                this.worker = null;
                this.usingWorker = false;
                this._startMainLoop();
            };
            this._postInit(this.activeSessionId);
            return true;
        } catch (e) {
            this.worker = null;
            return false;
        }
    }

    _ingest(msgs) {
        const cutoff = this.videoStartTime.getTime() - 5000;
        for (const m of msgs) {
            if (!m || !m.id || this.messageIds.has(m.id)) continue;
            const t = Date.parse(m.created_at);
            if (Number.isFinite(t) && t < cutoff) continue;
            this.messageIds.add(m.id);
            this.messages.push(m);
        }
        this.messages.sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
        if (this.messages.length > 3000) {
            const drop = this.messages.splice(0, this.messages.length - 3000);
            for (const d of drop) this.messageIds.delete(d.id);
        }
    }

    connectVideo(videoElement) {
        this.videoElement = videoElement;
        videoElement.addEventListener('timeupdate', () => this.updateUI(videoElement.currentTime));
        videoElement.addEventListener('seeking', () => {
            this.activeSessionId++;
            this.messages = [];
            this.messageIds.clear();
            this.winMin = null;
            this.winMax = null;
            if (!this._hasChannel()) return;
            if (this.chatList) this.chatList.innerHTML = '<br><div style="text-align:center;color:#888;">Syncing...</div>';
            if (this.usingWorker && this.worker) {
                try {
                    this.worker.postMessage({
                        type: 'seek',
                        channelId: this.channelId,
                        videoStartTimeMs: this.videoStartTime.getTime(),
                        currentTimeMs: videoElement.currentTime * 1000,
                        sessionId: this.activeSessionId
                    });
                } catch (e) {}
            } else {
                this._windowFetch();
            }
        });
        this.visibilityHandler = () => {
            if (!document.hidden && this.videoElement) this.updateUI(this.videoElement.currentTime);
        };
        document.addEventListener('visibilitychange', this.visibilityHandler);
        if (!this.usingWorker) this._startMainLoop();
        this.updateUI(videoElement.currentTime);
    }

    _startMainLoop() {
        if (!this._hasChannel()) return;
        if (this._loop) clearInterval(this._loop);
        this._loop = setInterval(() => {
            if (!this.videoElement) return;
            this.updateUI(this.videoElement.currentTime);
            this._windowFetch();
        }, 1000);
    }

    async _windowFetch() {
        if (!this._hasChannel() || this.fetching || !this.videoElement) return;
        const t = this.videoStartTime.getTime() + this.videoElement.currentTime * 1000;
        if (this.winMin !== null && t >= this.winMin && t <= this.winMax - 5000) return;
        this.fetching = true;
        try {
            const end = t + 90000;
            let cur = Math.floor(end * 1000);
            let pages = 0;
            let newMin = t, newMax = end;
            const out = [];
            while (pages < 8) {
                const data = await fetchJson(`https://kick.com/api/v2/channels/${this.channelId}/messages?cursor=${cur}`);
                if (!data) break;
                const msgs = data.messages || (data.data && data.data.messages) || [];
                if (!msgs.length) break;
                out.push(...msgs);
                const times = msgs.map((m) => Date.parse(m.created_at)).filter(Number.isFinite);
                if (times.length) newMin = Math.min(newMin, Math.min(...times));
                const next = data.cursor || (data.data && data.data.cursor) || data.next_cursor;
                if (!next) break;
                cur = next;
                pages++;
                if (times.length && Math.min(...times) <= t) break;
                await new Promise((r) => setTimeout(r, 120));
            }
            this.winMin = newMin;
            this.winMax = newMax;
            if (out.length) { this._ingest(out); this.updateUI(this.videoElement.currentTime); }
        } finally {
            this.fetching = false;
        }
    }

    parseContent(content) {
        if (!content) return "";
        const parts = [];
        let last = 0;
        const re = /\[emote:(\d+):([^\]]+)\]/g;
        let m;
        while ((m = re.exec(content)) !== null) {
            parts.push(escapeHtml(content.slice(last, m.index)));
            const id = escapeHtml(m[1]);
            const name = escapeHtml(m[2]);
            parts.push(`<img src="https://files.kick.com/emotes/${id}/fullsize" alt="${name}" title="${name}" style="height:1.8em;vertical-align:middle;display:inline-block;margin:0 2px;">`);
            last = m.index + m[0].length;
        }
        parts.push(escapeHtml(content.slice(last)));
        return parts.join('');
    }

    _renderBadgesHtml(identity) {
        if (!identity) return '';
        const legacy = identity.badges || [];
        const v2 = (identity.badges_v2 || []).filter(b => b.selected);
        if (!legacy.length && !v2.length) return '';

        const combined = [
            ...legacy.map(b => ({ ...b, _kind: 'legacy' })),
            ...v2.map(b => ({ ...b, _kind: 'v2' }))
        ];
        combined.sort((a, b) => (a.sort_order ?? 999) - (b.sort_order ?? 999));

        const parts = [];
        for (const b of combined) {
            if (b._kind === 'v2' && b.image_url) {
                const title = escapeHtml((b.name || '') + (b.metadata?.level ? ' ' + b.metadata.level : ''));
                const src = escapeHtml(b.image_url);
                parts.push('<img src="' + src + '" alt="' + title + '" title="' + title + '" style="display:inline-block;height:' + (b.name === 'level' ? 22 : 19) + 'px;width:auto;vertical-align:middle;margin-right:3px;">');
            } else if (b._kind === 'legacy') {
                if (b.type === 'subscriber' && b.count && this.channelSubBadges && this.channelSubBadges.length) {
                    const sorted = this.channelSubBadges.slice().sort((x, y) => y.months - x.months);
                    const matched = sorted.find(sb => sb.months <= b.count);
                    if (matched && matched.badge_image && matched.badge_image.src) {
                        const src = escapeHtml(matched.badge_image.src);
                        const alt = escapeHtml(matched.months + 'mo');
                        const title = escapeHtml('Subscriber (' + b.count + ' mois)');
                        parts.push('<img src="' + src + '" alt="' + alt + '" title="' + title + '" style="display:inline-block;height:19px;width:auto;vertical-align:middle;margin-right:3px;">');
                        continue;
                    }
                }
                let svg = Object.prototype.hasOwnProperty.call(KICK_BADGE_SVGS, b.type) ? KICK_BADGE_SVGS[b.type] : null;
                if (b.type === 'sub_gifter') {
                    const tiers = Object.keys(KICK_GIFT_BADGES).map(Number).sort((x, y) => y - x);
                    const tier = tiers.find(n => n <= (b.count || 1)) || tiers[tiers.length - 1];
                    svg = KICK_GIFT_BADGES[tier];
                }
                if (svg) {
                    const title = escapeHtml((b.text || b.type) + (b.type === 'sub_gifter' && b.count ? ' (' + b.count + ')' : ''));
                    parts.push('<span title="' + title + '" style="display:inline-flex;vertical-align:middle;margin-right:3px;">' + svg + '</span>');
                }
            }
        }
        return parts.join('');
    }

    updateUI(cwdSeconds) {
        if (!this.chatList) return;
        const absTime = this.videoStartTime.getTime() + (cwdSeconds * 1000);
        let limit = -1;
        for (let i = this.messages.length - 1; i >= 0; i--) {
            if (new Date(this.messages[i].created_at).getTime() <= absTime) { limit = i; break; }
        }
        if (limit === -1) return;
        const subset = this.messages.slice(Math.max(0, limit - 75), limit + 1);
        const lastM = subset[subset.length - 1];
        if (!lastM || (this.lastRenderedMsgId === lastM.id && subset.length >= 50)) return;

        this.chatList.innerHTML = subset.map(msg => {
            const rawColor = msg.sender?.identity?.color || '#53fc18';
            const color = /^#[0-9a-fA-F]{3,8}$/.test(rawColor) ? rawColor : '#53fc18';
            const username = escapeHtml(msg.sender?.username || 'User');
            return `
            <div style="margin-bottom:4px;line-height:1.4;word-wrap:break-word;">
                ${this._renderBadgesHtml(msg.sender?.identity)}<span style="color:${color};font-weight:bold;margin-right:5px;">${username}:</span>
                <span style="color:#efeff1;">${this.parseContent(msg.content)}</span>
            </div>`;
        }).join('');
        this.chatList.scrollTop = this.chatList.scrollHeight;
        this.lastRenderedMsgId = lastM.id;
    }
}

function formatTime(seconds) {
    if (!isFinite(seconds) || seconds < 0) return "0:00";

    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = Math.floor(seconds % 60);

    if (h > 0) {
        return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    } else {
        return `${m}:${s.toString().padStart(2, '0')}`;
    }
}

function getVolumeIcon(volume) {
    if (volume <= 0) return ICONS.volumeMute;
    if (volume < 0.2) return ICONS.volumeLow;
    if (volume < 0.5) return ICONS.volumeMedium;
    return ICONS.volumeHigh;
}

async function unlockVideo(triggerElement) {
    if (isUnlocking) return;
    const container = triggerElement.closest('.relative.flex.flex-col');
    if (!container || container.dataset.kickUnlockerProcessing) return;

    const containerRect = container.getBoundingClientRect();
    const fallbackMinHeight = Math.max(
        Math.round(containerRect.height || 0),
        Math.round((containerRect.width || 0) * 9 / 16),
        360
    );

    container.style.width = '100%';
    // max-height keeps the controls inside Kick's overflow:hidden wrapper
    container.style.maxHeight = '100%';

    if (containerRect.width > 0 && containerRect.height > 0) {
        container.style.aspectRatio = `${containerRect.width} / ${containerRect.height}`;
    } else {
        container.style.aspectRatio = '16 / 9';
    }

    if (activeChatController) {
        activeChatController.destroy();
        activeChatController = null;
    }
    if (activeChatWatchdog) {
        clearInterval(activeChatWatchdog);
        activeChatWatchdog = null;
    }
    if (activeHls) {
        activeHls.destroy();
        activeHls = null;
    }

    try {
        isUnlocking = true;

        // --- STEP 1: FULL WIPE & SPLASH ---
        container.innerHTML = `
            <div style="width:100%;height:100%;min-height:${fallbackMinHeight}px;background:#000;display:flex;flex-direction:column;justify-content:center;align-items:center;font-family:Inter,sans-serif;">
                <div style="font-size:24px;font-weight:bold;color:#53fc18;margin-bottom:8px;">🔓 Kick Unlocker</div>
                <div style="font-size:14px;color:rgba(255,255,255,0.7);">Searching stream...</div>
            </div>
        `;

        const pathParts = window.location.pathname.split('/').filter(Boolean);
        let channelSlug = null;
        let videoSlug = null;

        if (pathParts.length >= 3 && (pathParts[1] === 'video' || pathParts[1] === 'videos')) {
            channelSlug = pathParts[0];
            videoSlug = pathParts[2];
        } else if (pathParts.length >= 2 && pathParts[0] === 'video') {
            videoSlug = pathParts[1];
        } else if (pathParts.length >= 2 && pathParts[1] !== 'videos' && pathParts[1] !== 'video') {
            channelSlug = pathParts[0];
            videoSlug = pathParts[1];
        } else if (pathParts.length > 0) {
            channelSlug = pathParts[0];
            videoSlug = pathParts[pathParts.length - 1];
        }

        const resumeKey = getResumeKey(channelSlug || 'unknown', videoSlug || 'unknown');
        const playerSettingsKey = getPlayerSettingsKey(channelSlug || 'unknown', videoSlug || 'unknown');
        const savedPlayerSettings = loadPlayerSettings(playerSettingsKey);

        const capture = await resolveViaCapture(videoSlug);
        if (!capture) {
            container.innerHTML = `
              <div style="width:100%;height:100%;min-height:${fallbackMinHeight}px;background:#000;display:flex;flex-direction:column;justify-content:center;align-items:center;font-family:Inter,sans-serif;">
                  <div style="font-size:22px;color:#ff4444;font-weight:bold;margin-bottom:8px;">Stream Not Found</div>
                  <div style="font-size:13px;color:#aaa;margin-bottom:16px;">This VOD hasn't been captured yet.</div>
                  <button class="k-retry-btn" id="k-retry-unlock">Retry Stream</button>
              </div>`;
            const retryBtn = container.querySelector('#k-retry-unlock');
            if (retryBtn) {
                retryBtn.addEventListener('click', () => {
                    delete container.dataset.kickUnlockerProcessing;
                    unlockVideo(triggerElement);
                });
            }
            return;
        }
        const streamUrl = capture.url;

        // --- STEP 2: FULL UNLOCK ---
        container.dataset.kickUnlockerProcessing = "true";
        container.innerHTML = ''; // WIPE ALL
        container.style.background = '#000';

        // Try to use Kick's native chat sidebar
        const existingChat = document.querySelector('#chatroom-messages');
        let chatRoot = null;

        if (existingChat) {
            existingChat.innerHTML = '';
            chatRoot = existingChat;
            container.innerHTML = ''; // video fills the full container
        } else {
            // Fallback: custom side-by-side layout
            container.innerHTML = `<div style="display:flex;width:100%;height:100%;">
                <div id="unlocker-video-area" style="flex:1;background:#000;position:relative;"></div>
                <div id="unlocker-chat-area" style="width:320px;height:100%;border-left:1px solid #333;overflow:hidden;"></div>
            </div>`;
            chatRoot = container.querySelector('#unlocker-chat-area');
        }

        const startTime = capture.started_at ? new Date(capture.started_at) : new Date();
        const chatController = new ChatController(capture.channel_id, startTime, chatRoot, capture.channel_slug || channelSlug);
        activeChatController = chatController;
        chatController.init(null);

        // Kick re-mounts / re-renders #chatroom-messages during playback, which
        // wipes our injected list (and can replace the element entirely). Watch
        // continuously and re-attach whenever our list is no longer inside it.
        const mountChat = () => {
            if (activeChatController !== chatController) return;
            const native = document.querySelector('#chatroom-messages');
            if (!native) return;
            if (chatController.chatList && native.contains(chatController.chatList)) return;
            const area = container.querySelector('#unlocker-chat-area');
            if (area) area.remove();
            native.innerHTML = '';
            chatController.container = native;
            chatController.init(null);
            if (chatController.videoElement) {
                chatController.updateUI(chatController.videoElement.currentTime);
            }
        };
        if (activeChatWatchdog) clearInterval(activeChatWatchdog);
        activeChatWatchdog = setInterval(mountChat, 1000);

        const finalUrl = streamUrl + (streamUrl.includes('?') ? '&' : '?') + 'kick_ts=' + Date.now();
        let videoParent = existingChat ? container : container.querySelector('#unlocker-video-area');

        // Build Custom Player UI
        const playerHTML = `
            <div id="k-player" style="width:100%;height:100%;position:relative;background:black;overflow:hidden;font-family:Inter,sans-serif;">
                <video id="k-video" playsinline style="width:100%;height:100%;object-fit:contain;"></video>
                <div id="k-loading" class="visible" aria-hidden="true">
                    <div class="k-loading-spinner"></div>
                </div>
                <div id="k-controls" style="position:absolute;bottom:0;left:0;width:100%;padding:20px 15px 10px 15px;background:linear-gradient(to top, rgba(0,0,0,0.9), transparent);display:flex;flex-direction:column;opacity:0;transition:opacity 0.2s;">
                    <div id="k-track" style="width:100%;height:6px;padding:8px 0;background:rgba(255,255,255,0.3);background-clip:content-box;box-sizing:content-box;cursor:pointer;position:relative;margin-bottom:4px;border-radius:2px;">
                        <div id="k-track-tooltip">
                            <div id="k-track-tooltip-time">0:00</div>
                        </div>
                         <div id="k-progress" style="width:0%;height:100%;background:#53fc18;position:relative;border-radius:2px;"></div>
                    </div>
                    <div style="display:flex;align-items:center;justify-content:space-between;">
                        <div style="display:flex;align-items:center;gap:15px;">
                            <button id="k-play" style="background:none;border:none;cursor:pointer;opacity:0.9;" aria-label="Play/Pause">${ICONS.play}</button>
                            <span id="k-time" style="font-size:13px;color:#ddd;font-variant-numeric:tabular-nums;">0:00 / 0:00</span>
                            <div id="k-volume-wrap">
                                <button id="k-volume-btn" type="button" aria-label="Mute volume">${ICONS.volumeHigh}</button>
                                <input id="k-volume" type="range" min="0" max="1" step="0.01" value="1">
                                <span id="k-volume-value">100%</span>
                            </div>
                        </div>
                        <div style="display:flex;align-items:center;gap:15px;">
                            <button id="k-update-btn" type="button" title="Open latest update" style="display:none;">${ICONS.update}</button>
                            <div id="k-speed-wrap">
                                <button id="k-speed-btn" type="button">1x ▴</button>
                                <div id="k-speed-menu"></div>
                            </div>
                            <div id="k-quality-wrap">
                                <button id="k-quality-btn" type="button">Auto ▴</button>
                                <div id="k-quality-menu"></div>
                            </div>
                            <button id="k-theatre" style="background:none;border:none;cursor:pointer;opacity:0.9;padding:0;display:flex;align-items:center;" aria-label="Theatre mode" title="Theatre mode (t)">
                                <svg viewBox="0 0 24 24" style="width:22px;height:22px;fill:none;stroke:white;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;"><rect x="3" y="5" width="18" height="14" rx="1"></rect></svg>
                            </button>
                            <button id="k-fs" style="background:none;border:none;cursor:pointer;opacity:0.9;" aria-label="Fullscreen">${ICONS.maximize}</button>
                        </div>
                    </div>
                </div>
                <div id="k-seek-indicator" aria-hidden="true"></div>
                <button id="k-big-play" style="position:absolute;top:50%;left:50%;width:70px;height:70px;background:rgba(7,7,7,0.72);border-radius:50%;border:1px solid rgba(255,255,255,0.18);color:#fff;cursor:pointer;display:flex;align-items:center;justify-content:center;" aria-label="Play">
                    ${ICONS.bigPlay}
                </button>
            </div>
        `;

        videoParent.innerHTML = playerHTML;
        const pRoot = videoParent.querySelector('#k-player');
        const vid = videoParent.querySelector('#k-video');
        const controls = videoParent.querySelector('#k-controls');
        const btnPlay = videoParent.querySelector('#k-play');
        const btnFs = videoParent.querySelector('#k-fs');
        const btnTheatre = videoParent.querySelector('#k-theatre');
        const btnUpdate = videoParent.querySelector('#k-update-btn');
        const btnBig = videoParent.querySelector('#k-big-play');
        const progressBar = videoParent.querySelector('#k-progress');
        const track = videoParent.querySelector('#k-track');
        const trackTooltip = videoParent.querySelector('#k-track-tooltip');
        const trackTooltipTime = videoParent.querySelector('#k-track-tooltip-time');
        const timeDisplay = videoParent.querySelector('#k-time');
        const qualWrap = videoParent.querySelector('#k-quality-wrap');
        const qualBtn = videoParent.querySelector('#k-quality-btn');
        const qualMenu = videoParent.querySelector('#k-quality-menu');
        const speedWrap = videoParent.querySelector('#k-speed-wrap');
        const speedBtn = videoParent.querySelector('#k-speed-btn');
        const speedMenu = videoParent.querySelector('#k-speed-menu');
        const seekIndicator = videoParent.querySelector('#k-seek-indicator');
        const loadingOverlay = videoParent.querySelector('#k-loading');

        const volumeWrap = videoParent.querySelector('#k-volume-wrap');
        const volumeButton = videoParent.querySelector('#k-volume-btn');
        const volumeSlider = videoParent.querySelector('#k-volume');
        const volumeValue = videoParent.querySelector('#k-volume-value');
        const initialVolume = Number.isFinite(savedPlayerSettings.volume) ? savedPlayerSettings.volume : 1;
        let seekIndicatorTimeout = null;
        let hasStartedPlayback = false;
        let loadingStateTimeout = null;
        let previousVolumeBeforeMute = initialVolume > 0 ? initialVolume : 1;

        const updateVolumeSliderVisual = (volume) => {
            const percent = Math.max(0, Math.min(100, Math.round(volume * 100)));
            volumeSlider.style.setProperty('--k-volume-percent', `${percent}%`);
            volumeValue.textContent = `${percent}%`;
            volumeButton.innerHTML = getVolumeIcon(volume);
            volumeButton.setAttribute('aria-label', percent === 0 ? 'Unmute volume' : 'Mute volume');
            volumeWrap.dataset.muted = percent === 0 ? 'true' : 'false';
        };

        const applyVolume = (volume, { persist = true } = {}) => {
            const normalizedVolume = Math.max(0, Math.min(1, Number(volume) || 0));
            if (normalizedVolume > 0) previousVolumeBeforeMute = normalizedVolume;

            vid.muted = normalizedVolume === 0;
            vid.volume = normalizedVolume;
            volumeSlider.value = String(normalizedVolume);
            updateVolumeSliderVisual(normalizedVolume);

            if (persist) {
                savePlayerSettings(playerSettingsKey, { volume: normalizedVolume });
            }
        };

        const setLoadingState = (isLoading, { immediate = false } = {}) => {
            clearTimeout(loadingStateTimeout);

            if (!isLoading) {
                loadingOverlay.classList.remove('visible');
                return;
            }

            if (immediate) {
                loadingOverlay.classList.add('visible');
                return;
            }

            loadingStateTimeout = setTimeout(() => {
                if (!vid.paused && !vid.ended) {
                    loadingOverlay.classList.add('visible');
                }
            }, 250);
        };

        const showSeekIndicator = (direction) => {
            seekIndicator.innerHTML = direction === 'forward' ? ICONS.forward : ICONS.backward;
            seekIndicator.dataset.direction = direction;
            seekIndicator.classList.remove('visible');
            void seekIndicator.offsetWidth;
            seekIndicator.classList.add('visible');
            clearTimeout(seekIndicatorTimeout);
            seekIndicatorTimeout = setTimeout(() => {
                seekIndicator.classList.remove('visible');
            }, 850);
        };

        const togglePlay = () => { if (vid.paused) vid.play(); else vid.pause(); };

        activePlayerUi = {
            vid,
            qualWrap,
            speedWrap,
            showSeekIndicator,
            togglePlay,
            toggleFullscreen: () => btnFs.click(),
            toggleTheatre: () => btnTheatre?.click(),
            toggleMute: () => volumeButton.click(),
            applyVolume
        };
        bindGlobalPlayerListeners();

        applyVolume(initialVolume, { persist: false });

        // Speed Menu Setup
        const setSpeed = (rate, label) => {
            vid.playbackRate = rate;
            vid.preservesPitch = true;
            speedBtn.textContent = `${label} ▴`;
            [...speedMenu.querySelectorAll('.k-speed-option')].forEach((opt) => opt.classList.remove('active'));
            const matched = [...speedMenu.querySelectorAll('.k-speed-option')].find(opt => opt.textContent === label);
            if (matched) matched.classList.add('active');
            savePlayerSettings(playerSettingsKey, { speed: rate });
            speedWrap.classList.remove('open');
        };

        const speeds = [
            { rate: 0.5, label: '0.5x' },
            { rate: 0.75, label: '0.75x' },
            { rate: 1.0, label: '1x (Normal)' },
            { rate: 1.25, label: '1.25x' },
            { rate: 1.5, label: '1.5x' },
            { rate: 1.75, label: '1.75x' },
            { rate: 2.0, label: '2.0x' }
        ];

        speeds.forEach(sp => {
            const item = document.createElement('button');
            item.type = 'button';
            item.className = 'k-speed-option';
            item.textContent = sp.label;
            if (sp.rate === (savedPlayerSettings.speed || 1.0)) item.classList.add('active');
            item.addEventListener('click', (e) => {
                e.stopPropagation();
                setSpeed(sp.rate, sp.label);
            });
            speedMenu.appendChild(item);
        });

        speedBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            qualWrap.classList.remove('open');
            speedWrap.classList.toggle('open');
        });

        const initialSpeed = savedPlayerSettings.speed || 1.0;
        const matchedSpeedObj = speeds.find(s => s.rate === initialSpeed) || speeds[2];
        setSpeed(matchedSpeedObj.rate, matchedSpeedObj.label);

        getLatestReleaseInfo().then((release) => {
            if (!release || !btnUpdate?.isConnected) return;
            if (!/^https:\/\/github\.com\//i.test(release.htmlUrl || '')) return;

            btnUpdate.style.display = 'inline-flex';
            btnUpdate.title = `Update available: ${release.name || release.tagName}`;
            btnUpdate.addEventListener('click', () => {
                window.open(release.htmlUrl, '_blank', 'noopener,noreferrer');
            }, { once: true });
        });

        qualBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            speedWrap.classList.remove('open');
            qualWrap.classList.toggle('open');
        });

        volumeSlider.addEventListener('input', () => {
            applyVolume(parseFloat(volumeSlider.value));
        });

        volumeButton.addEventListener('click', () => {
            if (vid.volume <= 0 || vid.muted) {
                applyVolume(previousVolumeBeforeMute > 0 ? previousVolumeBeforeMute : 1);
                return;
            }

            previousVolumeBeforeMute = vid.volume > 0 ? vid.volume : previousVolumeBeforeMute;
            applyVolume(0);
        });

        chatController.connectVideo(vid);

        vid.addEventListener('click', togglePlay);
        btnPlay.addEventListener('click', togglePlay);
        btnBig.addEventListener('click', togglePlay);
        vid.addEventListener('play', () => {
            btnPlay.innerHTML = ICONS.pause;
            btnBig.classList.remove('visible');
        });
        vid.addEventListener('pause', () => {
            btnPlay.innerHTML = ICONS.play;
            btnBig.classList.add('visible');
        });
        vid.addEventListener('playing', () => {
            hasStartedPlayback = true;
            setLoadingState(false);
        });
        vid.addEventListener('waiting', () => {
            if (!vid.paused) setLoadingState(true);
        });
        vid.addEventListener('seeking', () => {
            if (hasStartedPlayback) setLoadingState(true);
        });
        vid.addEventListener('seeked', () => {
            if (!vid.paused && vid.readyState >= 3) setLoadingState(false);
        });
        vid.addEventListener('canplay', () => {
            if (!vid.paused && hasStartedPlayback) setLoadingState(false);
        });
        vid.addEventListener('stalled', () => {
            if (!vid.paused) setLoadingState(true);
        });
        vid.addEventListener('loadeddata', () => {
            if (vid.paused && !hasStartedPlayback) setLoadingState(false);
        });
        vid.addEventListener('ended', () => setLoadingState(false));
        let lastSave = 0;

        vid.addEventListener('timeupdate', () => {
            if (Date.now() - lastSave > 4000) {
                localStorage.setItem(resumeKey, vid.currentTime);
                lastSave = Date.now();
            }

            if (isFinite(vid.duration)) {
                progressBar.style.width = (vid.currentTime / vid.duration * 100) + '%';
                timeDisplay.textContent = `${formatTime(vid.currentTime)} / ${formatTime(vid.duration)}`;
            }
        });
        vid.addEventListener('ended', () => {
            localStorage.removeItem(resumeKey);
        });

        let isDraggingTrack = false;
        const updateTrackPosition = (e) => {
            if (!isFinite(vid.duration)) return;
            const rect = track.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            vid.currentTime = ratio * vid.duration;
        };

        track.addEventListener('mousedown', (e) => {
            isDraggingTrack = true;
            updateTrackPosition(e);
        });

        window.addEventListener('mousemove', (e) => {
            if (isDraggingTrack) {
                updateTrackPosition(e);
            }
        });

        window.addEventListener('mouseup', () => {
            if (isDraggingTrack) {
                isDraggingTrack = false;
            }
        });

        track.addEventListener('mousemove', (e) => {
            if (!isFinite(vid.duration)) return;
            const rect = track.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            const hoverTime = ratio * vid.duration;

            trackTooltipTime.textContent = formatTime(hoverTime);
            trackTooltip.style.left = `${ratio * rect.width}px`;
            trackTooltip.classList.add('visible');
        });
        track.addEventListener('mouseenter', () => {
            if (isFinite(vid.duration)) trackTooltip.classList.add('visible');
        });
        track.addEventListener('mouseleave', () => {
            trackTooltip.classList.remove('visible');
        });

        let hideControlsTimeout = null;
        const showControls = () => {
            controls.style.opacity = '1';
            clearTimeout(hideControlsTimeout);
            if (!vid.paused) {
                hideControlsTimeout = setTimeout(() => {
                    if (!vid.paused && !qualWrap.classList.contains('open') && !speedWrap.classList.contains('open')) {
                        controls.style.opacity = '0';
                    }
                }, 2500);
            }
        };

        pRoot.addEventListener('mousemove', showControls);
        pRoot.addEventListener('mouseenter', showControls);
        pRoot.addEventListener('mouseleave', () => {
            qualWrap.classList.remove('open');
            speedWrap.classList.remove('open');
            trackTooltip.classList.remove('visible');
            if (!vid.paused) controls.style.opacity = '0';
        });

        btnFs.addEventListener('click', () => { if (!document.fullscreenElement) pRoot.requestFullscreen(); else document.exitFullscreen(); });
        vid.addEventListener('dblclick', () => btnFs.click());

        // Kick's theatre layout is driven by data-theatre on .group/main
        const findGroupMain = () => document.querySelector('[class*="group/main"]');
        const isTheatreOn = () => {
            const el = findGroupMain();
            return el && el.getAttribute('data-theatre') === 'true';
        };
        const syncTheatreButton = () => {
            if (!btnTheatre) return;
            btnTheatre.style.opacity = isTheatreOn() ? '1' : '0.7';
        };
        btnTheatre.addEventListener('click', () => {
            const el = findGroupMain();
            if (!el) return;
            el.setAttribute('data-theatre', isTheatreOn() ? 'false' : 'true');
            syncTheatreButton();
        });
        // Keep the icon in sync when theatre is toggled elsewhere
        const groupMainEl = findGroupMain();
        if (groupMainEl) {
            const theatreObserver = new MutationObserver(syncTheatreButton);
            theatreObserver.observe(groupMainEl, { attributes: true, attributeFilter: ['data-theatre'] });
        }
        syncTheatreButton();

        if (Hls.isSupported()) {
            const hls = new Hls({ debug: false, enableWorker: false, lowLatencyMode: true });
            activeHls = hls;
            hls.loadSource(finalUrl);
            hls.attachMedia(vid);
            hls.on(Hls.Events.MANIFEST_LOADING, () => setLoadingState(true, { immediate: true }));
            hls.on(Hls.Events.MANIFEST_PARSED, () => {
                setLoadingState(false);
                const setQuality = (level, label, optionRef = null, qualitySettings = null) => {
                    hls.currentLevel = level;
                    qualBtn.textContent = `${label} ▴`;
                    [...qualMenu.querySelectorAll('.k-quality-option')].forEach((option) => option.classList.remove('active'));
                    if (optionRef) optionRef.classList.add('active');
                    if (qualitySettings) savePlayerSettings(playerSettingsKey, { quality: qualitySettings });
                    qualWrap.classList.remove('open');
                };

                const addQualityItem = (level, label, qualitySettings, isActive = false) => {
                    const item = document.createElement('button');
                    item.type = 'button';
                    item.className = 'k-quality-option';
                    item.textContent = label;
                    if (isActive) item.classList.add('active');
                    item.addEventListener('click', (e) => {
                        e.stopPropagation();
                        setQuality(level, label, item, qualitySettings);
                    });
                    qualMenu.appendChild(item);
                    return item;
                };

                const qualityItems = [];
                const autoItem = addQualityItem(-1, 'Auto', { mode: 'auto' }, true);

                hls.levels
                    .map((lvl, idx) => ({ lvl, idx }))
                    .sort((a, b) => (b.lvl.height || 0) - (a.lvl.height || 0))
                    .forEach(({ lvl, idx }) => {
                        qualityItems.push({
                            height: lvl.height,
                            level: idx,
                            label: `${lvl.height}p`,
                            element: addQualityItem(idx, `${lvl.height}p`, { mode: 'manual', height: lvl.height })
                        });
                    });

                const savedQuality = savedPlayerSettings.quality;
                if (savedQuality?.mode === 'manual') {
                    const matchedQuality = qualityItems.find((item) => item.height === savedQuality.height);
                    if (matchedQuality) {
                        setQuality(
                            matchedQuality.level,
                            matchedQuality.label,
                            matchedQuality.element,
                            { mode: 'manual', height: matchedQuality.height }
                        );
                    } else {
                        setQuality(-1, 'Auto', autoItem, { mode: 'auto' });
                    }
                } else {
                    setQuality(-1, 'Auto', autoItem, { mode: 'auto' });
                }

                vid.play().catch(() => btnBig.classList.add('visible'));
                const restoredSpeed = savedPlayerSettings.speed || 1.0;
                if (Number.isFinite(restoredSpeed) && restoredSpeed > 0) {
                    vid.playbackRate = restoredSpeed;
                    vid.preservesPitch = true;
                }
            });
            const savedTime = parseFloat(localStorage.getItem(resumeKey));

            if (Number.isFinite(savedTime) && savedTime > 1) {
                vid.addEventListener('loadedmetadata', () => {
                    if (Number.isFinite(vid.duration)) {
                        vid.currentTime = Math.min(savedTime, vid.duration - 1);
                    } else {
                        vid.currentTime = savedTime;
                    }
                }, { once: true });
            }

            hls.on(Hls.Events.ERROR, (e, data) => {
                if (data.fatal) setLoadingState(false);
                if (data.fatal) {
                    if (data.type === Hls.ErrorTypes.NETWORK_ERROR) hls.startLoad();
                    else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) hls.recoverMediaError();
                    else hls.destroy();
                }
            });
        } else if (vid.canPlayType('application/vnd.apple.mpegurl')) {
            vid.src = finalUrl;
        }

    } catch (e) { console.error(e); if (container) delete container.dataset.kickUnlockerProcessing; } finally { isUnlocking = false; }
}

const observer = new MutationObserver((mutations) => {
    const subscriberOverlay = document.querySelector('[data-testid="video-subscriber-only"]');
    if (subscriberOverlay) {
        const outerContainer = subscriberOverlay.closest('.relative.flex.flex-col.items-center.justify-center.overflow-hidden.rounded');
        if (outerContainer && !outerContainer.dataset.kickUnlockerProcessing && !isUnlocking) {
            unlockVideo(subscriberOverlay);
        }
    }
});
observer.observe(document.body, { childList: true, subtree: true });