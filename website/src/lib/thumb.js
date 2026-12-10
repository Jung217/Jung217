/**
 * 把 gallery 原圖網址轉成縮圖網址（由 scripts/optimize-images.py 產生）。
 *   /gallery/pottery/a.JPG              -> /thumbs/gallery/pottery/a.webp
 *   https://.../website/public/gallery/x.jpg -> https://.../website/public/thumbs/gallery/x.webp
 * 其他來源（如 Flickr）原樣傳回。
 */
const GALLERY_IMAGE_PATTERN = /^(.*?)\/gallery\/(.+)\.(jpe?g|png|webp)$/i;

export function toThumb(src) {
    if (!src) return src;
    const match = src.match(GALLERY_IMAGE_PATTERN);
    if (!match) return src;
    const [, prefix, rest] = match;
    if (prefix && !prefix.endsWith('/public')) return src;
    return `${prefix}/thumbs/gallery/${rest}.webp`;
}

/** <img onError>：縮圖載入失敗（例如還沒產生）時改用原圖。 */
export function fallbackToOriginal(original) {
    return (event) => {
        const img = event.currentTarget;
        if (img.dataset.fallback) return;
        img.dataset.fallback = '1';
        img.src = original;
    };
}
