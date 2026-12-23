# Worth Watching

A clean, distraction-free YouTube library and player built from Hacker News links, Tristan Hume's 2026 YouTube tier list, and curated AI, engineering, LLM, and robotics channels.

**Live site:** https://lettermantest.github.io/worth-watching/

## Screenshots

![Worth Watching browse grid](assets/browse.png)

![Hacker News top-voted videos](assets/hn-top.png)

## Features

- Filters out Shorts, videos under 4 minutes, and videos under 10,000 views
- Search by title or channel, plus filters for source, tier, year, length, and watched state
- Sort by newest, oldest, Hacker News points, or random
- Clean `youtube-nocookie.com` modal player with `Next` (`n` key), `Esc` to close, and direct links to HN threads
- Paste any YouTube URL to play it without recommendations or sidebar clutter

## Local Refresh

```bash
# Put YOUTUBE_API_KEY=... in .env
npm run build
npm run serve
```
