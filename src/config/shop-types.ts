// Shop types used by the home page and /theo-kieu-quan. Advice copy only: product
// suggestions link to category pages, never to products that may not exist.

export interface ShopType {
  id: string;
  title: string;
  /** One line under the tile on the home page. */
  hint: string;
  desc: string;
  tips: string[];
  /** Category links suggested for this shop type. */
  picks: { label: string; href: string }[];
}

export const shopTypes: ShopType[] = [
  {
    id: 'via-he',
    title: 'Quán cafe vỉa hè',
    hint: 'Ghế nhựa thấp, ghế xếp, bàn nhỏ',
    desc: 'Mặt bằng hẹp, khách ngồi nhanh, quán phải dọn vào cuối ngày. Ưu tiên ghế nhẹ, xếp chồng hoặc gấp gọn.',
    tips: [
      'Ghế nhựa đẩu thấp hoặc ghế xếp để dọn quán nhanh.',
      'Bàn vuông nhỏ ghép được khi khách đi nhóm đông.',
      'Chọn màu tối để đỡ lộ bụi đường.',
    ],
    picks: [
      { label: 'Ghế cafe', href: '/san-pham/ghe-cafe/' },
      { label: 'Bàn cafe', href: '/san-pham/ban-cafe/' },
    ],
  },
  {
    id: 'tra-sua',
    title: 'Quán trà sữa / trà chanh',
    hint: 'Ghế nhựa màu, bàn tròn nhỏ',
    desc: 'Khách trẻ, đi theo nhóm, hay chụp ảnh check-in. Ưu tiên ghế màu tươi, nhẹ, bàn tròn nhỏ xếp được nhiều chỗ.',
    tips: [
      'Ghế nhựa lưng tựa màu sáng, đồng bộ một tông.',
      'Bàn tròn nhỏ để xếp được nhiều chỗ ngồi.',
      'Chọn mẫu xếp chồng để dễ lau dọn cuối ngày.',
    ],
    picks: [
      { label: 'Ghế cafe', href: '/san-pham/ghe-cafe/' },
      { label: 'Bàn cafe', href: '/san-pham/ban-cafe/' },
    ],
  },
  {
    id: 'mini',
    title: 'Quán cafe nhỏ / mini',
    hint: 'Ghế inox, ghế tựa, bàn vuông',
    desc: 'Diện tích nhỏ, khách ngồi làm việc lâu, phong cách gọn gàng. Ưu tiên ghế có lưng tựa, bàn sát tường và quầy gọn.',
    tips: [
      'Ghế inox hoặc ghế tựa gỗ, có lưng tựa để ngồi lâu.',
      'Bàn vuông đặt sát tường để tiết kiệm lối đi.',
      'Xe quầy cafe nếu quán bán mang đi.',
    ],
    picks: [
      { label: 'Ghế cafe', href: '/san-pham/ghe-cafe/' },
      { label: 'Xe quầy cafe', href: '/san-pham/xe-quay-cafe/' },
    ],
  },
  {
    id: 'san-vuon',
    title: 'Quán sân vườn ngoài trời',
    hint: 'Ghế lưới, bàn ghế ngoài trời',
    desc: 'Không gian rộng, có nắng mưa, khách ngồi thư giãn. Ưu tiên ghế thoáng và dòng bàn ghế cafe ngoài trời.',
    tips: [
      'Ghế lưới hoặc ghế vải bố cho cảm giác thoáng.',
      'Chọn dòng bàn ghế cafe ngoài trời cho khu không có mái.',
      'Cất nệm ngồi khi mưa lớn để nệm bền hơn.',
    ],
    picks: [
      { label: 'Bàn ghế cafe ngoài trời', href: '/san-pham/ban-ghe-ngoai-troi/' },
      { label: 'Ghế cafe', href: '/san-pham/ghe-cafe/' },
    ],
  },
];
