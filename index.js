const express = require('express');
const app = express();
const PORT = process.env.PORT || 3000;

// 複数の公開サーバーを用意（上から順に試して、つながる所を使う）
const INSTANCES = [
  'https://nerdvpn.de',
  'https://yewtu.be',
  'https://nadeko.net',
  'https://datura.network',
  'https://privacyredirect.com'
];

// つながるサーバーからデータを取得する関数
async function fetchFromInstances(path) {
  for (const base of INSTANCES) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(`${base}${path}`, { signal: controller.signal });
      clearTimeout(timeout);
      if (res.ok) {
        const data = await res.json();
        return { data, base };
      }
    } catch (e) {
      // 失敗したら次のサーバーへ
    }
  }
  return null;
}

// 1. トップページ＆検索機能
app.get('/', async (req, res) => {
  const query = req.query.q || '';
  let videos = [];
  let usedBase = INSTANCES[0];
  let errorMsg = '';

  if (query) {
    const result = await fetchFromInstances(`/api/v1/search?q=${encodeURIComponent(query)}&type=video`);
    if (result && Array.isArray(result.data)) {
      videos = result.data;
      usedBase = result.base;
      if (videos.length === 0) errorMsg = '動画が見つかりませんでした。';
    } else {
      errorMsg = 'サーバーが混み合っています。少し待ってから再検索してください。';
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
        .item img { width: 140px; height: 80px; object-fit: cover; border-radius: 4px; }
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
          <a class="item" href="/watch?v=${v.videoId}&host=${encodeURIComponent(usedBase)}">
            <img src="${usedBase}/vi/${v.videoId}/mqdefault.jpg" alt="">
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

  const result = await fetchFromInstances(`/api/v1/videos/${videoId}`);
  if (!result) {
    return res.send('動画の読み込みに失敗しました。<a href="/">戻る</a>');
  }

  const { data, base } = result;
  const stream = data.formatStreams?.find(s => s.container === 'mp4') || data.formatStreams?.[0];
  const videoUrl = stream ? `${base}/latest_version?id=${videoId}&itag=${stream.itag}&local=true` : '';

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
      ${videoUrl ? `<video src="${videoUrl}" controls autoplay playsinline></video>` : '<p>再生できる動画ストリームが見つかりませんでした</p>'}
      <h2>${data.title}</h2>
      <p>${data.author}</p>
    </body>
    </html>
  `);
});

app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
