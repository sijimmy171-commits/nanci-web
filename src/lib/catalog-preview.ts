import 'server-only';

// Local catalogue review must not run the site's database reads or schema initializers.
export const catalogPreview = process.env.GLASS_PREVIEW === '1' || !process.env.DATABASE_URL;

export const catalogRfqPreview = catalogPreview || process.env.NODE_ENV !== 'production';
