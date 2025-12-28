import { defineField, defineType } from 'sanity';

export const category = defineType({
  name: 'category',
  title: 'Danh Mục',
  type: 'document',
  fields: [
    defineField({
      name: 'name',
      title: 'Tên',
      type: 'string',
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'slug',
      title: 'Slug',
      type: 'slug',
      options: { source: 'name', maxLength: 96 },
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'image',
      title: 'Hình Ảnh',
      type: 'image',
      options: { hotspot: true },
    }),
    defineField({
      name: 'description',
      title: 'Mô Tả',
      type: 'text',
      rows: 3,
    }),
    defineField({
      name: 'order',
      title: 'Thứ Tự',
      type: 'number',
      initialValue: 0,
    }),
  ],
  preview: {
    select: {
      title: 'name',
      media: 'image',
    },
  },
});
