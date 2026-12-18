import type React from 'react';
import { PromptData, PromptVersion } from '../types';

export function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function getOptimizedImageUrl(url: string | undefined, width: number, height?: number, quality = 70): string {
  if (!url) return '';
  if (url.startsWith('data:image/') || url.endsWith('.svg') || url.startsWith('/') || url.endsWith('.avif') || url.endsWith('.webp')) {
    return url;
  }
  if (!isSafeHttpUrl(url)) return '';

  const params = new URLSearchParams({
    url,
    w: String(width),
    q: String(quality),
    output: 'webp',
    il: '',
  });
  if (height) {
    params.append('h', String(height));
    params.append('fit', 'cover');
  }
  return `https://wsrv.nl/?${params.toString()}`;
}

export function handleImageError(e: React.SyntheticEvent<HTMLImageElement>, originalUrl?: string): void {
  const img = e.currentTarget;
  if (img.src.includes('wsrv.nl') && originalUrl && (originalUrl.startsWith('/') || isSafeHttpUrl(originalUrl))) {
    img.src = originalUrl;
  } else {
    img.style.display = 'none';
  }
}

export function resolveCurrentVersion(prompt: PromptData): PromptVersion {
  if (prompt.versions.length > 0) {
    return prompt.versions.find((v) => v.id === prompt.currentVersionId) || prompt.versions[prompt.versions.length - 1];
  }
  return {
    id: prompt.currentVersionId,
    content: prompt.currentContent ?? '',
    createdAt: prompt.updatedAt,
  };
}

export function getPaginationRange(currentPage: number, totalPages: number): Array<number | '...'> {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1);

  const leftSibling = Math.max(currentPage - 1, 1);
  const rightSibling = Math.min(currentPage + 1, totalPages);
  const showLeftDots = leftSibling > 2;
  const showRightDots = rightSibling < totalPages - 2;

  if (!showLeftDots && showRightDots) {
    return [1, 2, 3, 4, 5, '...', totalPages];
  }
  if (showLeftDots && !showRightDots) {
    return [1, '...', totalPages - 4, totalPages - 3, totalPages - 2, totalPages - 1, totalPages];
  }
  return [1, '...', leftSibling, currentPage, rightSibling, '...', totalPages];
}

export function getAuthHeaders(): Record<string, string> {
  const token = typeof localStorage !== 'undefined' ? localStorage.getItem('pf_auth_token') : null;
  return token ? { Authorization: `Bearer ${token}` } : {};
}
