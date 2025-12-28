import { defineField, defineType } from 'sanity';

export const product = defineType({
  name: 'product',
  title: 'Sản Phẩm',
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
      name: 'category',
      title: 'Danh Mục',
      type: 'reference',
      to: [{ type: 'category' }],
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'images',
      title: 'Hình Ảnh',
      type: 'array',
      of: [{ type: 'image', options: { hotspot: true } }],
      validation: (rule) => rule.min(1),
    }),
    defineField({
      name: 'price',
      title: 'Giá',
      type: 'number',
      validation: (rule) => rule.required().min(0),
    }),
    defineField({
      name: 'originalPrice',
      title: 'Giá Gốc',
      type: 'number',
      description: 'Giá trước khi giảm (nếu có)',
    }),
    defineField({
      name: 'description',
      title: 'Mô Tả',
      type: 'text',
      rows: 4,
    }),
    defineField({
      name: 'material',
      title: 'Chất Liệu',
      type: 'string',
    }),
    defineField({
      name: 'dimensions',
      title: 'Kích Thước',
      type: 'string',
      description: 'VD: 180x90x75 cm',
    }),
    defineField({
      name: 'colors',
      title: 'Màu Sắc',
      type: 'array',
      of: [{ type: 'string' }],
      options: { layout: 'tags' },
    }),
    defineField({
      name: 'badges',
      title: 'Nhãn',
      type: 'array',
      of: [{ type: 'string' }],
      options: {
        list: [
          { title: 'Mới', value: 'new' },
          { title: 'Bán chạy', value: 'bestseller' },
          { title: 'Giảm giá', value: 'sale' },
          { title: 'Hết hàng', value: 'out-of-stock' },
        ],
      },
    }),
    defineField({
      name: 'isFeatured',
      title: 'Nổi Bật',
      type: 'boolean',
      initialValue: false,
    }),
    defineField({
      name: 'isNew',
      title: 'Mới',
      type: 'boolean',
      initialValue: false,
    }),
  ],
  preview: {
    select: {
      title: 'name',
      subtitle: 'category.name',
      media: 'images.0',
    },
  },
});
