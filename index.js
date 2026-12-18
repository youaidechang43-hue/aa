const express = require('express');
const { Innertube } = require('youtubei.js');

const app = express();
const PORT = process.env.PORT || 3000;

let ytPromise = Innertube.create({ lang: 'ja', location: 'JP' });

// 1. トップページ＆検索機能
app.get('/', async (req, res) => {
  const query = req.query.q || '';
  let videos = [];
  let errorMsg = '';

  if (query) {
    try {
      const yt = await ytPromise;
      const search = await yt.search(query, { type: 'video' });
      videos = (search.videos || []).map(v => ({
        id: v.id,
        title: v.title?.toString() || 'タイトルなし',
        author: v.author?.name || '',
        views: v.short_view_count?.toString() || '',
        thumb: v.thumbnails?.[0]?.url || ''
      }));
      if (videos.length === 0) errorMsg = '動画が見つかりませんでした。';
    } catch (e) {
      errorMsg = '検索エラー: ' + e.message;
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

// 2. 動画再生ページ（ストリームURLを取得してスマホで直接再生する方式）
app.get('/watch', async (req, res) => {
  const videoId = req.query.v;
  if (!videoId) return res.redirect('/');

  try {
    const yt = await ytPromise;
    const info = await yt.getBasicInfo(videoId);
    const title = info.basic_info?.title || '動画再生';
    const author = info.basic_info?.author || '';

    // 音声付きMP4のストリーム情報（直リンクURL）を取得
    const format = info.chooseFormat({ type: 'video+audio', quality: 'best', format: 'mp4' });
    const streamUrl = format?.decipher(yt.session.player) || format?.url || '';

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
        ${streamUrl ? `<video src="${streamUrl}" controls autoplay playsinline></video>` : '<p>ストリームURLの取得に失敗しました</p>'}
        <h2>${title}</h2>
        <p>${author}</p>
      </body>
      </html>
    `);
  } catch (e) {
    res.send(`取得エラー: ${e.message} <a href="/">戻る</a>`);
  }
});

app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
