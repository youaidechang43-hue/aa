const express = require('express');
const app = express();
const PORT = process.env.PORT || 3000;

// Invidiousの正しいAPIサーバー一覧
const INVIDIOUS_LIST = [
  'https://nadeko.net',
  'https://nerdvpn.de',
  'https://f5.si',
  'https://yewtu.be',
  'https://datura.network'
];

// Piped（別のYouTube代替システム）のAPIサーバー一覧
const PIPED_LIST = [
  'https://kavin.rocks',
  'https://tokhmi.xyz',
  'https://adminforge.de',
  'https://piped.yt'
];

// タイムアウト付きfetch
async function safeFetch(url) {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(5000),
    headers: { 'User-Agent': 'Mozilla/5.0' }
  });
  if (!res.ok) throw new Error('HTTP error');
  const text = await res.text();
  if (!text.startsWith('{') && !text.startsWith('[')) throw new Error('Not JSON');
  return JSON.parse(text);
}

// 1. トップページ＆検索機能（InvidiousとPipedの両方を試す）
app.get('/', async (req, res) => {
  const query = req.query.q || '';
  let videos = [];
  let errorMsg = '';

  if (query) {
    // まずInvidiousを試す
    for (const base of INVIDIOUS_LIST) {
      try {
        const data = await safeFetch(`${base}/api/v1/search?q=${encodeURIComponent(query)}&type=video`);
        if (Array.isArray(data) && data.length > 0) {
          videos = data.map(v => ({
            id: v.videoId,
            title: v.title,
            author: v.author,
            views: v.viewCountText || '',
            thumb: `${base}/vi/${v.videoId}/mqdefault.jpg`
          }));
          break;
        }
      } catch (e) {}
    }

    // Invidiousが全滅ならPipedを試す
    if (videos.length === 0) {
      for (const base of PIPED_LIST) {
        try {
          const data = await safeFetch(`${base}/search?q=${encodeURIComponent(query)}&filter=videos`);
          if (data && Array.isArray(data.items) && data.items.length > 0) {
            videos = data.items.map(v => {
              const id = v.url?.split('v=')[1] || '';
              return {
                id,
                title: v.title,
                author: v.uploaderName,
                views: v.views ? `${v.views}回視聴` : '',
                thumb: v.thumbnail
              };
            }).filter(v => v.id);
            break;
          }
        } catch (e) {}
      }
    }

    if (videos.length === 0) {
      errorMsg = '現在すべての公開API（Invidious / Piped）が応答しませんでした。';
    }
  }

  res.send(`
    <!DOCTYPE html>
    <html lang="ja">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>シンプルTube</title>
      <style>
        body { font-family: sans-serif; max-width: 800px; margin: 20px auto; padding: 0 15px; background: #111; color: #fff; }
        input { padding: 10px; width: 70%; font-size: 16px; border-radius: 4px; border: none; }
        button { padding: 10px 15px; font-size: 16px; cursor: pointer; background: #cc0000; color: #fff; border: none; border-radius: 4px; }
        .item { display: flex; gap: 15px; margin-top: 15px; background: #222; padding: 10px; border-radius: 8px; text-decoration: none; color: #fff; }
        .item img { width: 140px; height: 80px; object-fit: cover; border-radius: 4px; background: #333; }
        .item h3 { margin: 0 0 5px 0; font-size: 15px; }
        .item p { margin: 0; font-size: 12px; color: #aaa; }
      </style>
    </head>
    <body>
      <h1>シンプルTube</h1>
      <form action="/" method="GET">
        <input type="text" name="q" value="${query}" placeholder="動画を検索..." required>
        <button type="submit">検索</button>
      </form>
      ${errorMsg ? `<p style="color:#ff6b6b;">${errorMsg}</p>` : ''}
      <div>
        ${videos.map(v => `
          <a class="item" href="/watch?v=${v.id}">
            <img src="${v.thumb}" alt="">
            <div>
              <h3>${v.title}</h3>
              <p>${v.author} • ${v.views}</p>
            </div>
          </a>
        `).join('')}
      </div>
    </body>
    </html>
  `);
});

// 2. 動画再生ページ（InvidiousとPipedの両方を試す）
app.get('/watch', async (req, res) => {
  const videoId = req.query.v;
  if (!videoId) return res.redirect('/');

  let title = '';
  let author = '';
  let videoUrl = '';

  // まずInvidiousから動画ストリームを取得
  for (const base of INVIDIOUS_LIST) {
    try {
      const data = await safeFetch(`${base}/api/v1/videos/${videoId}`);
      const stream = data.formatStreams?.find(s => s.container === 'mp4') || data.formatStreams?.[0];
      if (stream) {
        title = data.title;
        author = data.author;
        videoUrl = `${base}/latest_version?id=${videoId}&itag=${stream.itag}&local=true`;
        break;
      }
    } catch (e) {}
  }

  // ダメならPipedから動画ストリームを取得
  if (!videoUrl) {
    for (const base of PIPED_LIST) {
      try {
        const data = await safeFetch(`${base}/streams/${videoId}`);
        const stream = data.videoStreams?.find(s => !s.videoOnly && s.format === 'MPEG_4') || data.videoStreams?.find(s => !s.videoOnly);
        if (stream) {
          title = data.title;
          author = data.uploader;
          videoUrl = stream.url;
          break;
        }
      } catch (e) {}
    }
  }

  if (!videoUrl) {
    return res.send('動画の読み込みに失敗しました。<a href="/">戻る</a>');
  }

  res.send(`
    <!DOCTYPE html>
    <html lang="ja">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>${title}</title>
      <style>
        body { font-family: sans-serif; max-width: 800px; margin: 20px auto; padding: 0 15px; background: #111; color: #fff; }
        video { width: 100%; border-radius: 8px; background: #000; }
        a { color: #4da6ff; }
      </style>
    </head>
    <body>
      <p><a href="/">← 検索に戻る</a></p>
      <video src="${videoUrl}" controls autoplay playsinline></video>
      <h2>${title}</h2>
      <p>${author}</p>
    </body>
    </html>
  `);
});

app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
