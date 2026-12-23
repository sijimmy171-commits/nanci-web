import Image from 'next/image';
import type { CatalogImage } from '@/lib/catalog';

// Account for the different white margins in the three uncropped factory photos.
const framing = {
  double120: 'scale-[1.45]',
  double160: 'scale-[1.7]',
  triple160: 'scale-[1.12] translate-y-[8%]',
};

export default function ShedPhoto({ image, view }: {
  image: CatalogImage; view: 'card' | 'thumbnail' | 'gallery';
}) {
  if (!image.shedPhoto) return null;
  const card = view === 'card';
  const thumbnail = view === 'thumbnail';
  return (
    <span className={`absolute inset-x-0 overflow-hidden ${card ? 'top-0 bottom-5 sm:bottom-0' : thumbnail ? 'inset-y-0' : 'top-10 bottom-3 sm:top-14 sm:bottom-5'}`}>
      <Image src={image.src} alt={thumbnail || card ? '' : image.caption} fill loading={card ? 'lazy' : 'eager'}
        sizes={thumbnail ? '140px' : card ? '(min-width: 1024px) 660px, (min-width: 640px) 82vw, 65vw' : '(min-width: 1024px) 960px, 100vw'}
        className={`object-contain mix-blend-multiply ${framing[image.shedPhoto]} ${card ? 'max-[480px]:[transform:scale(1.2)]' : ''}`} />
    </span>
  );
}
