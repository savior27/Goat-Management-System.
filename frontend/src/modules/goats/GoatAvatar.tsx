import { useState } from 'react';
import { Tag } from 'lucide-react';
import { resolveMediaUrl } from '../../config/env';

interface GoatAvatarProps {
  photoUrl?: string | null;
  name?: string | null;
  tagNumber: string;
  size?: 'sm' | 'md' | 'lg';
}

const SIZE_CLASSES = {
  sm: 'h-10 w-10 rounded-xl text-xs',
  md: 'h-12 w-12 rounded-xl text-sm',
  lg: 'h-20 w-20 sm:h-24 sm:w-24 rounded-2xl text-xl',
};

export function GoatAvatar({
  photoUrl,
  name,
  tagNumber,
  size = 'sm',
}: GoatAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const resolvedUrl = resolveMediaUrl(photoUrl);

  if (resolvedUrl && !imgFailed) {
    return (
      <img
        src={resolvedUrl}
        alt={name ? `${name} (${tagNumber})` : tagNumber}
        onError={() => setImgFailed(true)}
        className={`shrink-0 border border-[#D4DBD0] object-cover bg-[#EEF7F0] ${SIZE_CLASSES[size]}`}
      />
    );
  }

  const label = name?.trim()
    ? name.trim().slice(0, 2).toUpperCase()
    : tagNumber.slice(-2);

  return (
    <div
      className={`flex shrink-0 flex-col items-center justify-center border border-[#C5E3CB] bg-gradient-to-br from-[#EEF7F0] to-[#DCECE0] font-bold text-[#1B4332] ${SIZE_CLASSES[size]}`}
      aria-hidden="true"
    >
      {size === 'lg' ? (
        <Tag className="h-7 w-7 text-[#2D6A4F]" />
      ) : (
        <span>{label}</span>
      )}
    </div>
  );
}
