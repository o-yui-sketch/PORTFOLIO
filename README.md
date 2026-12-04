# ポートフォリオ

GitHub Pages で公開できる静的なポートフォリオです。HTML と CSS だけで動作し、ビルドやパッケージのインストールは必要ありません。

## 構成

```text
index.html
style.css
works/
  sample-reading-log/
    index.html
    style.css
    app.js
    assets/        作品専用の画像など（必要な場合）
  project-name/    新しい作品ごとにフォルダーを追加
    index.html
    style.css
    assets/
```

各作品の HTML、CSS、画像はそれぞれのフォルダーにまとめます。作品固有の変更がほかの作品の表示に影響しにくく、フォルダー単位で確認・更新できます。

## 読書ログの保存について

- 読書ログは Cookie ではなく `localStorage` に保存します。記録は使用中のブラウザー内に保存され、GitHub Pages や外部サーバーには送信されません。
- 同じブラウザープロフィールでサイトを開けば記録を確認できますが、別の端末・ブラウザーとは同期されません。
- ブラウザーのサイトデータを消去すると記録も消えます。大切な記録は別の場所にも控えてください。
- 共有端末では、同じブラウザープロフィールを使う人に記録を見られる可能性があります。`localStorage` 自体は暗号化されていません。

## 作品を追加する

- トップページの文章やプロフィールは `index.html` を編集します。
- トップページの色やレイアウトはルートの `style.css` を編集します。作品専用の見た目は作品フォルダー内の `style.css` に記述します。
- `works/sample-reading-log/` を新しい作品名のフォルダーにコピーし、その中の `index.html` と `style.css` を作品に合わせて変更します。画像などは、その作品フォルダー内の `assets/` に置きます。
- `index.html` の「制作物」セクションに、作品カードを追加して詳細ページへリンクします。次の例をカードのひな形として使えます。

```html
<article class="project-card">
  <p class="project-card-type">カテゴリ / 年</p>
  <h3>作品名</h3>
  <p class="project-card-description">作品の目的や内容を簡潔に紹介します。</p>
  <p class="project-card-tech">使用技術：HTML / CSS</p>
  <div class="project-card-links">
    <a href="works/作品フォルダー名/">詳細を見る ↗</a>
  </div>
</article>
```

GitHub や作品の公開 URL がある場合は、作品カードや詳細ページにリンクを追加してください。`works/sample-reading-log/` は動作する読書ログのサンプルアプリです。ポートフォリオに実績として掲載する場合は、実際に取り組んだ内容に合わせて紹介文を更新してください。

外部フォントの読み込みにはインターネット接続が必要です。外部フォントを使わない場合は `index.html` の Google Fonts 関連の記述を削除してください。

## GitHub Pages で公開する

1. GitHub にリポジトリを作り、このフォルダーのファイルを push します。
2. リポジトリの **Settings → Pages** を開きます。
3. **Build and deployment** の **Source** で **Deploy from a branch** を選びます。
4. 公開するブランチ（通常は `main`）とフォルダー（`/(root)`）を選んで **Save** します。
5. Pages の設定画面に表示される URL で公開状態を確認します。
