'use client';

import { toThumb, fallbackToOriginal } from '@/lib/thumb';

/** 顯示 gallery 縮圖；縮圖不存在時自動改用原圖。其餘 props 直接交給 <img>。 */
export default function ThumbImg({ src, alt = '', ...props }) {
    return <img src={toThumb(src)} alt={alt} onError={fallbackToOriginal(src)} {...props} />;
}
