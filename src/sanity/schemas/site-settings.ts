import { defineField, defineType } from 'sanity';

export const siteSettings = defineType({
  name: 'siteSettings',
  title: 'Cài Đặt',
  type: 'document',
  fields: [
    defineField({
      name: 'announcement',
      title: 'Thông Báo',
      type: 'string',
      description: 'Thông báo hiển thị trên header',
    }),
    defineField({
      name: 'heroSlides',
      title: 'Banner',
      type: 'array',
      of: [
        {
          type: 'object',
          fields: [
            defineField({
              name: 'image',
              title: 'Hình Ảnh',
              type: 'image',
              options: { hotspot: true },
              validation: (rule) => rule.required(),
            }),
            defineField({
              name: 'title',
              title: 'Tiêu Đề',
              type: 'string',
            }),
            defineField({
              name: 'subtitle',
              title: 'Phụ Đề',
              type: 'string',
            }),
            defineField({
              name: 'link',
              title: 'Liên Kết',
              type: 'string',
            }),
          ],
          preview: {
            select: {
              title: 'title',
              media: 'image',
            },
          },
        },
      ],
    }),
  ],
  preview: {
    prepare() {
      return {
        title: 'Cài Đặt Trang Web',
      };
    },
  },
});
