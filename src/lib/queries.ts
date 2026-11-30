// GROQ Queries for Sanity data fetching

// Products
// Only products with a slug and a category: the detail route is /san-pham/<categorySlug>/<slug>.
export const FEATURED_PRODUCTS = `*[_type == "product" && isFeatured == true && defined(slug.current) && defined(category->slug.current)][0...8] {
  _id,
  name,
  slug,
  "category": category->name,
  "categorySlug": category->slug.current,
  images,
  price,
  originalPrice,
  badges,
  isNew
}`;

export const ALL_PRODUCTS = `*[_type == "product"] | order(_createdAt desc) {
  _id,
  name,
  slug,
  "category": category->name,
  "categorySlug": category->slug.current,
  images,
  price,
  originalPrice,
  badges,
  isNew,
  isFeatured
}`;

export const PRODUCT_BY_SLUG = `*[_type == "product" && slug.current == $slug][0] {
  _id,
  name,
  slug,
  "category": category->{name, slug},
  images,
  price,
  originalPrice,
  description,
  material,
  dimensions,
  colors,
  badges,
  isNew,
  isFeatured
}`;

export const PRODUCTS_BY_CATEGORY = `*[_type == "product" && category._ref == $categoryId] | order(_createdAt desc) {
  _id,
  name,
  slug,
  images,
  price,
  originalPrice,
  badges,
  isNew
}`;

export const PRODUCTS_BY_CATEGORY_SLUG = `*[_type == "product" && category->slug.current == $categorySlug] | order(_createdAt desc) {
  _id,
  name,
  slug,
  "category": category->name,
  "categorySlug": category->slug.current,
  images,
  price,
  originalPrice,
  material,
  badges,
  isNew
}`;

export const RELATED_PRODUCTS = `*[_type == "product" && category->slug.current == $categorySlug && _id != $currentId][0...4] {
  _id,
  name,
  slug,
  "category": category->name,
  "categorySlug": category->slug.current,
  images,
  price,
  originalPrice,
  badges,
  isNew
}`;

// Categories
export const ALL_CATEGORIES = `*[_type == "category"] | order(order asc) {
  _id,
  name,
  slug,
  image,
  description
}`;

export const CATEGORY_BY_SLUG = `*[_type == "category" && slug.current == $slug][0] {
  _id,
  name,
  slug,
  image,
  description
}`;

// Blog Posts
export const ALL_POSTS = `*[_type == "post"] | order(publishedAt desc) {
  _id,
  title,
  slug,
  excerpt,
  mainImage,
  publishedAt
}`;

export const POST_BY_SLUG = `*[_type == "post" && slug.current == $slug][0] {
  _id,
  title,
  slug,
  excerpt,
  mainImage,
  body,
  publishedAt
}`;

export const RECENT_POSTS = `*[_type == "post"] | order(publishedAt desc)[0...3] {
  _id,
  title,
  slug,
  excerpt,
  mainImage,
  publishedAt
}`;

// Testimonials
export const ALL_TESTIMONIALS = `*[_type == "testimonial"] {
  _id,
  name,
  avatar,
  content,
  rating
}`;

// Site Settings
export const SITE_SETTINGS = `*[_type == "siteSettings"][0] {
  announcement,
  heroSlides
}`;
