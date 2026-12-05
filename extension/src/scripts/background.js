// Background Service Worker
console.log("Kick Unlocker: Background service worker started");

// Only these hosts may be fetched through FETCH_JSON (defense-in-depth against
// SSRF / arbitrary-URL abuse if a content script is ever compromised).
const ALLOWED_JSON_HOSTS = ['kick.com', 'rid.feeltheheat.tech', 'api.github.com'];

function isAllowedJsonUrl(url) {
    try {
        const u = new URL(url);
        if (u.protocol !== 'https:') return false;
        return ALLOWED_JSON_HOSTS.some(
            (h) => u.hostname === h || u.hostname.endsWith('.' + h)
        );
    } catch (e) {
        return false;
    }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    // Only accept messages from this extension's own contexts
    if (!sender || sender.id !== chrome.runtime.id) return;

    if (message.action === 'FETCH_JSON') {
        if (!isAllowedJsonUrl(message.url)) {
            console.warn("[Kick Unlocker] blocked non-allowlisted fetch:", message.url);
            sendResponse({ data: null });
            return true;
        }
        fetchJsonAsync(message.url).then(data => {
            sendResponse({ data });
        }).catch(() => {
            sendResponse({ data: null });
        });
        return true;
    }

    if (message.action === "GET_LATEST_RELEASE") {
        getLatestReleaseAsync().then((release) => {
            sendResponse({ release });
        }).catch(() => {
            sendResponse({ release: null });
        });
        return true;
    }
});

async function fetchJsonAsync(url) {
    try {
        const response = await fetch(url, {
            method: 'GET',
            headers: {
                'Accept': 'application/json, text/plain, */*'
            },
            cache: 'no-store'
        });
        if (!response.ok) return null;
        return await response.json();
    } catch (e) {
        return null;
    }
}

async function getLatestReleaseAsync() {
    try {
        const response = await fetch('https://api.github.com/repos/czM000/KickNoSub/releases/latest', {
            headers: {
                'Accept': 'application/vnd.github+json'
            },
            cache: 'no-store'
        });

        if (!response.ok) return null;

        const data = await response.json();
        return {
            tagName: data.tag_name,
            htmlUrl: data.html_url,
            name: data.name
        };
    } catch (e) {
        return null;
    }
}
