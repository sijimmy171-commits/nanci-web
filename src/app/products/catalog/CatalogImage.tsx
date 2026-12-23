'use client';

import Image, { type ImageProps } from 'next/image';
import { useState } from 'react';

type Props = Omit<ImageProps, 'src' | 'onError'> & { src: string };

// Catalog assets are local. Serve small diagrams and compressed photos directly.
// Larger images can still use responsive sizes, with one retry from the original.
export default function CatalogImage({ src, alt, unoptimized, ...props }: Props) {
  const [failedSrc, setFailedSrc] = useState<string>();
  const direct = unoptimized || src === failedSrc || src.startsWith('/catalog/suspension/') ||
    src.startsWith('/catalog/epoxy/') || src.startsWith('/catalog/covers/disc');
  return <Image {...props} src={src} alt={alt} unoptimized={direct}
    onError={direct ? undefined : () => setFailedSrc(src)} />;
}
