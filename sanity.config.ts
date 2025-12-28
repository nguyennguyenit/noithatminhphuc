import { defineConfig } from 'sanity';
import { structureTool } from 'sanity/structure';

// Basic Sanity Studio configuration
// Schemas will be added in Phase 02
export default defineConfig({
  name: 'noithatminhphuc',
  title: 'Nội Thất Minh Phúc',
  projectId: import.meta.env.PUBLIC_SANITY_PROJECT_ID || 'placeholder',
  dataset: import.meta.env.PUBLIC_SANITY_DATASET || 'production',
  plugins: [structureTool()],
  schema: {
    types: [],
  },
});
