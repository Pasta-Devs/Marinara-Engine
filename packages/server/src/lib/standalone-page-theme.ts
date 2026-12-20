// These pages load before or outside the app. Mirror its editor backgrounds without loading client assets.
export const STANDALONE_PAGE_THEME = `
  :root {
    color-scheme: dark;
    --bg: #121114;
    --text: #eee;
    --muted: #bbb;
    --accent: #f4a35d;
    --error: #f8a5a5;
    --success: #1db954;
  }
  @media (prefers-color-scheme: light) {
    :root {
      color-scheme: light;
      --bg: #faf8ff;
      --text: #1a1025;
      --muted: #595361;
      --accent: #874107;
      --error: #aa1928;
      --success: #086434;
    }
  }
  body { background: var(--bg); color: var(--text); }
  a { color: var(--accent); }
`;
