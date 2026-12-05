const API = "https://rid.feeltheheat.tech";
const RESERVED = new Set([
  "video", "videos", "categories", "search", "auth", "login", "signup",
  "following", "browse", "settings", "subscriptions", "drops", "messages",
  "terms-of-service", "privacy"
]);

function slugFromUrl(url) {
  try {
    const u = new URL(url);
    if (!/(^|\.)kick\.com$/i.test(u.hostname)) return null;
    const parts = u.pathname.split("/").filter(Boolean);
    if (!parts.length) return null;
    const first = decodeURIComponent(parts[0]).toLowerCase();
    if (RESERVED.has(first)) return null;
    return first;
  } catch (e) {
    return null;
  }
}

const $chan = document.getElementById("chan");
const $sub = document.getElementById("sub");
const $btn = document.getElementById("follow");
const $msg = document.getElementById("msg");

function setButton(label, cls, disabled) {
  $btn.textContent = label;
  $btn.className = cls;
  $btn.disabled = disabled;
}

async function refresh() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const slug = tab && tab.url ? slugFromUrl(tab.url) : null;

  if (!slug) {
    $chan.textContent = "No channel";
    $sub.textContent = "Open a Kick channel page first.";
    $btn.style.display = "none";
    return;
  }

  $btn.style.display = "";
  $chan.textContent = slug;
  $sub.textContent = "Checking…";
  $msg.textContent = "";
  setButton("Follow", "primary", true);

  try {
    const r = await fetch(API + "/follow/" + encodeURIComponent(slug));
    const j = r.ok ? await r.json() : { followed: false };

    if (j.followed) {
      if (j.status === "pending") {
        $sub.textContent = "Capture starts within the hour.";
        setButton("Queued", "quiet", true);
      } else {
        $sub.textContent = "This channel is already being captured.";
        setButton("Following", "quiet", true);
      }
      return;
    }

    $sub.textContent = "Add this channel to the capture queue.";
    setButton("Follow", "primary", false);
    $btn.onclick = () => follow(slug);
  } catch (e) {
    $sub.textContent = "Could not reach the server.";
    setButton("Retry", "primary", false);
    $btn.onclick = refresh;
  }
}

async function follow(slug) {
  setButton("Following…", "primary", true);
  try {
    const rr = await fetch(API + "/follow", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug })
    });

    if (rr.ok) {
      const jj = await rr.json().catch(() => ({}));
      if (jj.status === "pending") {
        $sub.textContent = "Capture starts within the hour.";
        setButton("Queued", "quiet", true);
      } else {
        $sub.textContent = "This channel is already being captured.";
        setButton("Following", "quiet", true);
      }
    } else {
      const jj = await rr.json().catch(() => ({}));
      const detail = (jj && jj.detail) ? String(jj.detail) : "Something went wrong.";
      if (rr.status === 429) {
        $sub.textContent = "Too many requests. Try again later.";
        setButton("Follow", "primary", false);
        $btn.onclick = () => follow(slug);
      } else if (rr.status === 503) {
        $sub.textContent = detail;
        setButton("Retry", "primary", false);
        $btn.onclick = () => follow(slug);
      } else {
        $sub.textContent = detail;
        setButton("Follow", "primary", true);
      }
    }
  } catch (e) {
    $sub.textContent = "Network error.";
    setButton("Retry", "primary", false);
    $btn.onclick = () => follow(slug);
  }
}

refresh();
