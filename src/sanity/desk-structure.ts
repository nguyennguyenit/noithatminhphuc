import type { StructureResolver } from 'sanity/structure';

export const deskStructure: StructureResolver = (S) =>
  S.list()
    .title('Nội Thất Minh Phúc')
    .items([
      // Products Section
      S.listItem()
        .title('Sản Phẩm')
        .schemaType('product')
        .child(S.documentTypeList('product').title('Sản Phẩm')),

      // Categories Section
      S.listItem()
        .title('Danh Mục')
        .schemaType('category')
        .child(S.documentTypeList('category').title('Danh Mục')),

      S.divider(),

      // Blog Section
      S.listItem()
        .title('Bài Viết')
        .schemaType('post')
        .child(S.documentTypeList('post').title('Bài Viết')),

      // Testimonials Section
      S.listItem()
        .title('Đánh Giá')
        .schemaType('testimonial')
        .child(S.documentTypeList('testimonial').title('Đánh Giá')),

      S.divider(),

      // Site Settings - Single Document
      S.listItem()
        .title('Cài Đặt')
        .child(
          S.document()
            .schemaType('siteSettings')
            .documentId('siteSettings')
            .title('Cài Đặt Trang Web')
        ),
    ]);
