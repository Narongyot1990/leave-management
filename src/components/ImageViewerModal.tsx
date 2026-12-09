'use client';

import { AnimatePresence } from 'framer-motion';
import AdminModalShell from '@/components/AdminModalShell';

interface ImageViewerModalProps {
  language?: 'th' | 'en';
  imageUrl: string | null;
  onClose: () => void;
}

export function getProxiedImageUrl(url: string) {
  if (!url) return '';
  return `/api/car-wash/image?url=${encodeURIComponent(url)}`;
}

export default function ImageViewerModal({ imageUrl, onClose, language = 'th' }: ImageViewerModalProps) {
  return (
    <AnimatePresence>
      {imageUrl && (
        <AdminModalShell
          onClose={onClose}
          contentClassName="w-full sm:max-w-2xl rounded-[var(--radius-xl)] overflow-hidden"
        >
          <img src={getProxiedImageUrl(imageUrl)} alt={language === 'en' ? 'Photo' : 'รูปภาพ'} className="w-full h-auto max-h-[85vh] object-contain" style={{ background: 'var(--bg-inset)' }} />
        </AdminModalShell>
      )}
    </AnimatePresence>
  );
}
