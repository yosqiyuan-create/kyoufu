/* 恐怖の町 - 場面の絵（画像ファイル）を表示する
   絵はデータ側の "art" に画像ファイルの場所を書いて指定する（例: "images/events/r_wallet.png"）。
   画像ファイルが無い・読めない場合は、何も表示しない（模様などで代用しない）。 */
'use strict';
const Art = (() => {
  const OK = /\.(png|jpe?g|webp|gif|svg)$/i;
  function image(src, opt = {}) {
    if (!src || !OK.test(String(src))) return null;
    const im = document.createElement('img');
    im.className = 'art' + (opt.enemy ? ' enemy' : ''); im.alt = ''; im.decoding = 'async';
    im.style.display = 'none';
    im.onload = () => { im.style.display = ''; };
    im.onerror = () => im.remove();
    im.src = src; return im;
  }
  return { image };
})();
