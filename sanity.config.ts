import { defineConfig } from 'sanity';
import { structureTool } from 'sanity/structure';
import { product, category, post, testimonial, siteSettings } from './src/sanity/schemas';
import { deskStructure } from './src/sanity/desk-structure';

export default defineConfig({
  name: 'noithatminhphuc',
  title: 'Nội Thất Minh Phúc',
  projectId: import.meta.env.PUBLIC_SANITY_PROJECT_ID || 'placeholder',
  dataset: import.meta.env.PUBLIC_SANITY_DATASET || 'production',
  plugins: [
    structureTool({
      structure: deskStructure,
    }),
  ],
  schema: {
    types: [product, category, post, testimonial, siteSettings],
  },
});
