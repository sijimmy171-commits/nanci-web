import { useState } from 'react';
import CatalogImage from './CatalogImage';
import { Maximize2 } from 'lucide-react';
import type { CatalogImage as GalleryImage } from '@/lib/catalog';
import Modal from './Modal';
import ShedPhoto from './ShedPhoto';

export default function Gallery({ media, name, zh }: { media: GalleryImage[]; name: string; zh: boolean }) {
  const [index, setIndex] = useState(0);
  const [enlarged, setEnlarged] = useState(false);
  const { src, caption, reference, drawing, shedPhoto } = media[index];
  const alt = shedPhoto ? caption : name + ' · ' + caption;
  const note = shedPhoto
    ? (zh ? '照片仅供伞形参考。具体型号及交直流类别请以手册为准。' : 'Photo for shed profile reference only. See the manual for the model and AC/DC rating.')
    : (zh ? '仅供系列参考，手册未指定单个型号。' : 'Series reference only. No individual model is specified.');
  return (
    <div className="min-w-0">
      <button type="button" aria-label={zh ? '放大图片' : 'Enlarge image'} onClick={() => setEnlarged(true)}
        className="group relative flex h-[clamp(164px,24svh,230px)] w-full cursor-zoom-in items-start justify-between overflow-hidden bg-[#f3f6f8] p-3 sm:h-[350px] lg:h-[416px] lg:p-5">
        {shedPhoto ? <ShedPhoto image={media[index]} view="gallery" /> :
          <CatalogImage src={src} alt={alt} fill loading="eager" sizes="(min-width: 1024px) 600px, 92vw"
            className={src === '/glass/overview_glass_string.png' ? 'object-cover' : 'object-contain px-4 pt-11 pb-4 mix-blend-multiply sm:px-7 sm:pt-14 sm:pb-6'} />}
        <span className="relative bg-white/95 px-2 py-1 text-left text-[11px] font-medium text-slate-600">{caption}</span>
        <span className="relative grid size-9 shrink-0 place-items-center bg-white text-gray-700 group-hover:text-bmw-blue"><Maximize2 size={17} /></span>
      </button>
      {media.length > 1 && (
        <div className="mt-2 flex flex-wrap gap-2 sm:mt-4">
          {media.map((image, i) => (
            <button type="button" key={image.src} onClick={() => setIndex(i)} aria-pressed={index === i}
              aria-label={image.shedPhoto ? image.caption : image.caption.split(' · ').at(-1)}
              className="relative h-12 w-[16%] max-w-20 cursor-pointer border border-gray-200 hover:border-gray-400 aria-pressed:border-bmw-blue aria-pressed:ring-1 aria-pressed:ring-bmw-blue sm:h-16">
              {image.shedPhoto ? <ShedPhoto image={image} view="thumbnail" /> :
                <CatalogImage src={image.src} alt="" fill loading="eager" sizes="80px" className="object-contain p-1" />}
            </button>
          ))}
        </div>
      )}
      {reference && (drawing || shedPhoto) && (
        <p className="mt-2 text-xs leading-4 text-slate-600">{note}</p>
      )}
      {enlarged && (
        <Modal wide title={caption} zh={zh} close={() => setEnlarged(false)}>
          <div className="relative h-[68dvh]"><CatalogImage src={src} alt={alt} fill unoptimized className="object-contain p-3" /></div>
          {reference && <p className="px-4 pb-4 text-center text-sm text-gray-600">{note}</p>}
        </Modal>
      )}
    </div>
  );
}
