<a id="readme-top"></a>

<div align="center">
  <img src="logo.png" alt="KickNoSub Logo" width="120" height="120">

  <h3 align="center">KickNoSub</h3>

  <p align="center">
    A Chrome extension that plays Kick subscriber-only VODs through Kick's unsigned CDN,
    with chat replay and full player controls.
    <br />
    <br />
    <a href="../../issues">Report Bug</a>
    &middot;
    <a href="../../issues">Request Feature</a>
  </p>
</div>

## About This Project

**KickNoSub** is a Chrome extension that lets you watch Kick **subscriber-only VODs** in a normal
browser tab, with chat replay and full player controls.

The capture service is **hosted and run by the project maintainer**. You don't need to run a
server, install Python, or leave a PC on. You only install the extension.

> **There is no retroactive bypass.** If a broadcast was never captured while live, it cannot be
> unlocked afterwards. That is a property of Kick/IVS, not a bug we can fix.

This project is intended **for educational, research, and learning purposes only.**

## Installation

1. Go to [**Releases**](../../releases/latest) and download the latest `KickNoSub.zip`.
2. Unzip the file.
3. Open `chrome://extensions` (or `edge://extensions`).
4. Enable **Developer mode**.
5. Click **Load unpacked** and select the unzipped folder.

Chrome on Windows/macOS blocks non-Web-Store extensions unless Developer mode is enabled. This
project is **not** published to the Chrome Web Store: paywall-circumvention tools are not
eligible.

**Chrome / Edge only.** The manifest uses a Manifest V3 `service_worker`, which Firefox does not
support.

## How to use

### 1. Follow the channel you want recorded

VODs are captured **while the channel is live**, so the service needs to know which channels to
watch. Open the channel page on Kick, click the KickNoSub icon in your toolbar, and press
**Follow**.

![KickNoSub popup showing a followed channel](follow.png)

> **Following is global.** When you follow a channel, it is added to a shared capture queue that
> benefits every KickNoSub user. If someone else already followed the same channel, its VODs are
> already being captured for everyone. You never need to follow the same channel twice.


### 2. Watch the VOD

Once that channel has gone live and the broadcast has ended, open its VOD at
`kick.com/<channel>/videos/<id>`. KickNoSub replaces the paywall overlay with a player and
replays chat in Kick's native sidebar.

- Controls: play/pause, seek, volume, speed, quality, theatre, fullscreen.
- Position, volume, speed, and quality are remembered per video.

> **Follow before the stream starts.** Capture happens live. A broadcast that already ended
> without being captured cannot be unlocked retroactively.

## Features

- Unlocks subscriber-only Kick VODs with a native HLS player.
- Full controls: play/pause, seek, volume, speed, quality, theatre, fullscreen.
- **Chat replay** in Kick's native sidebar, synced to the playhead (badges, emotes, colours).
- Remembers position, volume, speed, and quality per video.
- **Follow** channels from the toolbar popup; new channels enter a capture queue.
- No analytics, no telemetry, no accounts.

## How it works

1. A capture service polls followed channels and detects when one goes live.
2. While live, it calls Kick's playback endpoint anonymously and stores the resulting
   `master.m3u8` (the `recordingId` is global per broadcast, so capture work scales with
   *channels*, not viewers).
3. A read API serves the stored URL for a VOD's ULID.
4. The extension detects the subscriber-only overlay on a VOD page, looks up the ULID, and feeds
   the stored URL to hls.js, with chat replayed in Kick's native sidebar.

Video is fetched **directly from Kick's CDN by your browser**; the backend only returns the URL,
it never proxies media.

## Backend & privacy

The extension talks to one read API.

- `GET /rid/{ulid}` returns the playable `master.m3u8` (HTTP 410 once expired).
- `POST /follow` / `GET /follow/{slug}` handle queue status.

- **Admission queue:** at most **15 channels/hour** are promoted to capture, with a hard cap of
  **500** active channels. This bounds cost regardless of follow volume.
- **Privacy:** no IPs, identifiers, or telemetry are stored. The extension sends only a channel
  slug (`/follow`) and a VOD ULID (`/rid`).
- Because the backend is shared, all users share one capture instance and its 500-channel cap.
- The capture service is hosted by the maintainer; there is nothing to run on your side.

## Limitations

- **Chrome/Edge only** (MV3 `service_worker`).
- **Capture-while-live only** — no retroactive unlock.
- VOD URLs live about **30 days** (`start + 30d`); expired entries return 410 and the player
  falls back to "not captured".
- Chat replay depends on Kick's message API. If chat was disabled or cleared on the VOD, the
  panel shows "Chat unavailable for this video."
- Channels that haven't streamed in the last 30 days cannot be followed.

## Support the Project

If you find **KickNoSub** useful, please consider giving it a **star** on GitHub!

## Legal Disclaimer

This project is provided strictly for **educational and research purposes**.

It is **not intended to**:

- Bypass subscriber-only restrictions or paywalls.
- Enable piracy, redistribution, or unauthorized downloading of content.
- Violate Kick's Terms of Service or applicable laws.

By using this project, you agree that:

- You are responsible for your own actions.
- The authors are not liable for any misuse.
- You will comply with all relevant laws and platform policies.

If you enjoy content on Kick, please support creators through official channels.

## Contributing

Contributions are welcome!

1. Fork the project
2. Create your feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a pull request

## License

This project is licensed under the **MIT License**.
See the full license in [`LICENSE`](LICENSE).

## Acknowledgments

- [@Enmn](https://github.com/Enmn) original author of KickNoSub.
- Kick API ecosystem
- Open-source community
- Chrome Extensions platform
