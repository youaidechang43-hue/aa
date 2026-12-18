const express = require('express');
const app = express();
const PORT = process.env.PORT || 3000;

// 生きているInvidiousの公開インスタンス（調子が悪い時は別のURLに変えるだけ）
const API_BASE = 'https://nadeko.net';

// 1. トップページ＆検索機能
app.get('/', async (req, res) => {
  const query = req.query.q || '';
  let videos = [];

  if (query) {
    try {
      const response = await fetch(`${API_BASE}/api/v1/search?q=${encodeURIComponent(query)}&type=video`);
      videos = await response.json();
    } catch (e) {
      console.error(e);
    }
  }

  // 画面のHTMLをそのまま返す
  res.send(`
    <!DOCTYPE html>
    <html lang="ja">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>シンプルTube</title>
      <style>
        body { font-family: sans-serif; max-width: 800px; margin: 20px auto; padding: 0 15px; background: #111; color: #fff; }
        input { padding: 10px; width: 70%; font-size: 16px; }
        button { padding: 10px 15px; font-size: 16px; cursor: pointer; }
        .item { display: flex; gap: 15px; margin-top: 20px; background: #222; padding: 10px; border-radius: 8px; text-decoration: none; color: #fff; }
        .item img { width: 160px; border-radius: 4px; }
      </style>
    </head>
    <body>
      <h1>シンプルTube</h1>
      <form action="/" method="GET">
        <input type="text" name="q" value="${query}" placeholder="動画を検索..." required>
        <button type="submit">検索</button>
      </form>
      <div>
        ${videos.map(v => `
          <a class="item" href="/watch?v=${v.videoId}">
            <img src="${API_BASE}/vi/${v.videoId}/mqdefault.jpg" alt="">
            <div>
              <h3>${v.title}</h3>
              <p>${v.author} • ${v.viewCountText || ''}</p>
            </div>
          </a>
        `).join('')}
      </div>
    </body>
    </html>
  `);
});

// 2. 動画再生ページ
app.get('/watch', async (req, res) => {
  const videoId = req.query.v;
  if (!videoId) return res.redirect('/');

  try {
    const response = await fetch(`${API_BASE}/api/v1/videos/${videoId}`);
    const data = await response.json();
    
    // 音声付きの動画ストリーム（MP4）を取得し、Invidious経由のURLに書き換える
    const stream = data.formatStreams?.find(s => s.container === 'mp4') || data.formatStreams?.[0];
    const videoUrl = stream ? `${API_BASE}/latest_version?id=${videoId}&itag=${stream.itag}&local=true` : '';

    res.send(`
      <!DOCTYPE html>
      <html lang="ja">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>${data.title}</title>
        <style>
          body { font-family: sans-serif; max-width: 800px; margin: 20px auto; padding: 0 15px; background: #111; color: #fff; }
          video { width: 100%; border-radius: 8px; background: #000; }
          a { color: #4da6ff; }
        </style>
      </head>
      <body>
        <p><a href="/">← 検索に戻る</a></p>
        ${videoUrl ? `<video src="${videoUrl}" controls autoplay playsinline></video>` : '<p>動画の読み込みに失敗しました</p>'}
        <h2>${data.title}</h2>
        <p>${data.author}</p>
      </body>
      </html>
    `);
  } catch (e) {
    res.send('エラーが発生しました。別のインスタンスを試してください。');
  }
});

app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
