import { defineConfig } from 'sanity';
import { structureTool } from 'sanity/structure';
import { product, category, post, testimonial, siteSettings } from './src/sanity/schemas';
import { deskStructure } from './src/sanity/desk-structure';

export default defineConfig({
  name: 'noithatminhphuc',
  title: 'Nội Thất Minh Phúc',
  projectId: 'pwmuz9sx',
  dataset: 'production',
  plugins: [
    structureTool({
      structure: deskStructure,
    }),
  ],
  schema: {
    types: [product, category, post, testimonial, siteSettings],
  },
});
