import type { Locale } from './i18n';
import type { PublicProduct } from './product-cards';
import { getProductCategoryLabel, type ProductCategoryKey } from './product-taxonomy.ts';

// Explicit, local-only examples for reviewing non-empty CMS lists without database access.
export function sampleProducts(locale: Locale): PublicProduct[] {
  const zh = locale === 'zh';
  function sample(productCategory: ProductCategoryKey, model: string, name: string, imageUrl: string, specs: string): PublicProduct {
    return {
      id: 'preview-' + model, productCategory, category: getProductCategoryLabel(productCategory, locale),
      name: (zh ? '样例 · ' : 'Sample · ') + name, model, imageUrl, specs, description: null,
    };
  }
  return [
    sample('glass-insulators', 'LXP1-70', zh ? '标准型玻璃绝缘子' : 'Standard glass insulator',
      '/glass/standard_photo.png', zh ? '对应一项手册规格' : 'Single catalog match'),
    sample('glass-insulators', 'U240BP/170', zh ? '耐污型玻璃绝缘子' : 'Anti-pollution glass insulator',
      '/glass/stain_photo.png', zh ? '按连接标记选型' : 'Select by coupling'),
    sample('glass-insulators', 'DEMO-GLASS-01', zh ? '定制玻璃绝缘子' : 'Custom glass insulator',
      '/glass/overview_glass_string.png', zh ? '仅在后台维护' : 'Available only in the CMS'),
    sample('suspension-disc-insulators', '24942G', zh ? '盘形悬式绝缘子' : 'Disc suspension insulator',
      '/catalog/covers/disc.jpg', zh ? '按货号选型' : 'Select by catalog number'),
    sample('post-insulators', '34431W', zh ? '支柱绝缘子' : 'Post insulator',
      '/catalog/covers/post.png', zh ? '按目录号选型' : 'Select by catalog number'),
  ];
}
