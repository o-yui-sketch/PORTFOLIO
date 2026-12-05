# どうぶつバランス

動物を交互に積み上げ、タワーを崩した側が負けになるブラウザーゲームです。ひとり用とPhotonを使ったオンライン対戦に対応しています。

## 遊び方

- ← / →キーで落下する動物を左右へ移動
- 画面をクリック・タップした位置へ移動して落下
- スペースキーで動物を落下
- 部屋を作ってコードを共有するか、相手のコードで部屋に参加
- オンライン対戦では2人が交互に動物を落とす
- 台の外に3匹落ちると対局終了となり、最後の崩落を招いた側が負け
- 「ひとりで遊ぶ」では、3匹落ちるまでのハイスコアに挑戦
- 動物ごとに形状・大きさが異なり、重心が支点から外れると傾いて落下します

## 使用技術

- HTML
- CSS
- JavaScript
- Canvas
- Matter.js
- Photon Realtime Core JavaScript SDK
- Vite

## Photonの設定

1. Node.js 22以上を用意し、`works/animal-tower-battle/`で`npm ci`を実行します。
2. `.env.example`を`.env.local`にコピーし、`VITE_PHOTON_APP_ID`に軍儀と同じPhoton Realtime App IDを設定します。App IDはクライアントに含まれる公開IDです。秘密鍵や認証情報は設定しないでください。
3. `npm run dev`でローカル起動し、`npm run build`で配信用ファイルを確認します。

GitHub Pagesへの公開では、リポジトリの`PHOTON_APP_ID`変数を使用します。PhotonのApp IDは軍儀と共用し、異なるApp Versionを使って部屋を分離します。対戦にはHTTP(S)で配信されたページと、同じApp ID・App Version・東京リージョンが必要です。

PhotonのMaster Clientが物理演算と勝敗を管理しますが、判定は部屋内のクライアントで行われます。信頼できるサーバー判定や切断後の対局復元には対応していません。
