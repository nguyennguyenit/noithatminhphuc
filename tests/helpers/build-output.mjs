// Where `pnpm build` writes its output, relative to the project root (the Vercel adapter's
// Build Output API layout). One place to change when the adapter changes.
// Used by tests/dist (via dist-helpers), tests/build and scripts/lighthouse-seo.sh.
export const OUTPUT_DIR = '.vercel/output';
export const STATIC_DIR = `${OUTPUT_DIR}/static`;
export const SERVER_DIR = `${OUTPUT_DIR}/functions`;
/** Build Output API config; tests/dist uses its mtime as the build time. */
export const CONFIG_FILE = `${OUTPUT_DIR}/config.json`;
