export type GalleryScope = 'exterior' | 'interior';

export interface VehicleGalleryPhoto {
  id: string;
  modelGroupId: string;
  scope: GalleryScope;
  colorId: string;
  colorName: string;
  angleLabel: string;
  imageUrl: string;
  isCustom?: boolean;
}

export interface VehicleColorOption {
  id: string;
  scope: GalleryScope;
  nameEn: string;
  nameTh: string;
  swatchHex: string;
  swatchBorderHex?: string;
  secondaryHex?: string;
  description: string;
  coverImageUrl: string;
}

export interface VehicleGalleryModel {
  id: string;
  brand: string;
  name: string;
  subtitle: string;
  matchedModelIds: string[];
  exteriorColors: VehicleColorOption[];
  interiorColors: VehicleColorOption[];
  photos: VehicleGalleryPhoto[];
}

export const VEHICLE_GALLERY_MODELS: VehicleGalleryModel[] = [
  {
    id: 'deepal-s05',
    brand: 'DEEPAL',
    name: 'DEEPAL S05 (BEV / REEV)',
    subtitle: 'SUV ไฟฟ้าดีไซน์สปอร์ต · สีตัวถัง 5 สี · ห้องโดยสาร 2 โทนสี',
    matchedModelIds: ['deepal-s05-ev', 'deepal-s05-reev'],
    exteriorColors: [
      {
        id: 's05-ext-white',
        scope: 'exterior',
        nameEn: 'Moonlight White',
        nameTh: 'สีขาวมูนไลท์',
        swatchHex: '#F4F5F7',
        swatchBorderHex: '#CBD5E1',
        description: 'ขาวสว่างคมชัด ตัดกับกระจกมองข้างสีดำเงา',
        coverImageUrl: '/assets/aistudio/S05______2__137592d9.jpg',
      },
      {
        id: 's05-ext-silver',
        scope: 'exterior',
        nameEn: 'Mercury Silver',
        nameTh: 'สีเงินเมอร์คิวรี',
        swatchHex: '#D5DFD8',
        swatchBorderHex: '#94A3B8',
        description: 'โทนเงินอมเขียวอ่อนมินิมอล สะท้อนแสงหรูหรา',
        coverImageUrl: '/assets/aistudio/S05_______2__38939105.jpg',
      },
      {
        id: 's05-ext-gray',
        scope: 'exterior',
        nameEn: 'Ganymede Gray',
        nameTh: 'สีเทาแกนีมีด',
        swatchHex: '#6F757D',
        description: 'เทาเมทัลลิกเข้ม ให้ลุคสปอร์ตพรีเมียม',
        coverImageUrl: '/assets/aistudio/S05______2__a8a3b4f8.jpg',
      },
      {
        id: 's05-ext-black',
        scope: 'exterior',
        nameEn: 'Deep Space Black',
        nameTh: 'สีดำดีพสเปซ',
        swatchHex: '#1D1F24',
        description: 'ดำเงาลึก ดุดัน เรียบหรูทุกมุมมอง',
        coverImageUrl: '/assets/aistudio/S05____747b8dd1.jpg',
      },
      {
        id: 's05-ext-blue',
        scope: 'exterior',
        nameEn: 'Sky Blue',
        nameTh: 'สีฟ้าสกายบลู',
        swatchHex: '#92BDD4',
        description: 'ฟ้าพาสเทลสดใส สะดุดตาแนวรถไฟฟ้าสมัยใหม่',
        coverImageUrl: '/assets/aistudio/S05______2__9d99105f.jpg',
      },
    ],
    interiorColors: [
      {
        id: 's05-int-black',
        scope: 'interior',
        nameEn: 'Black',
        nameTh: 'ภายในสีดำ (ตะเข็บส้ม)',
        swatchHex: '#23262B',
        secondaryHex: '#EA7A36',
        description: 'เบาะหนังสีดำเดินด้ายตะเข็บส้ม พร้อมคอนโซลหน้าทรงสปอร์ต',
        coverImageUrl: '/assets/aistudio/S05__________3__ad545ae1.jpg',
      },
      {
        id: 's05-int-orange',
        scope: 'interior',
        nameEn: 'Orange',
        nameTh: 'ภายในสีส้มทูโทน',
        swatchHex: '#CC6B3C',
        secondaryHex: '#23262B',
        description: 'ห้องโดยสารโทนสีส้มเทอร์ราคอตตา ตัดคอนโซลดำ ให้ความรู้สึกอบอุ่นหรูหรา',
        coverImageUrl: '/assets/aistudio/S05___________2__9919d23d.jpg',
      },
    ],
    photos: [
      // Moonlight White
      {
        id: 's05-white-front',
        modelGroupId: 'deepal-s05',
        scope: 'exterior',
        colorId: 's05-ext-white',
        colorName: 'Moonlight White (สีขาวมูนไลท์)',
        angleLabel: 'ด้านหน้าตรง',
        imageUrl: '/assets/aistudio/S05_____50d6a181.jpg',
      },
      {
        id: 's05-white-front34',
        modelGroupId: 'deepal-s05',
        scope: 'exterior',
        colorId: 's05-ext-white',
        colorName: 'Moonlight White (สีขาวมูนไลท์)',
        angleLabel: 'ด้านหน้าเฉียง',
        imageUrl: '/assets/aistudio/S05______2__137592d9.jpg',
      },
      {
        id: 's05-white-side',
        modelGroupId: 'deepal-s05',
        scope: 'exterior',
        colorId: 's05-ext-white',
        colorName: 'Moonlight White (สีขาวมูนไลท์)',
        angleLabel: 'ด้านข้างตัวรถ',
        imageUrl: '/assets/aistudio/S05______3__94335cf8.jpg',
      },
      {
        id: 's05-white-rear34',
        modelGroupId: 'deepal-s05',
        scope: 'exterior',
        colorId: 's05-ext-white',
        colorName: 'Moonlight White (สีขาวมูนไลท์)',
        angleLabel: 'ด้านหลังเฉียง',
        imageUrl: '/assets/aistudio/S05______4__77edf8af.jpg',
      },

      // Mercury Silver
      {
        id: 's05-silver-front',
        modelGroupId: 'deepal-s05',
        scope: 'exterior',
        colorId: 's05-ext-silver',
        colorName: 'Mercury Silver (สีเงินเมอร์คิวรี)',
        angleLabel: 'ด้านหน้าตรง',
        imageUrl: '/assets/aistudio/S05______380c0cb7.jpg',
      },
      {
        id: 's05-silver-front34',
        modelGroupId: 'deepal-s05',
        scope: 'exterior',
        colorId: 's05-ext-silver',
        colorName: 'Mercury Silver (สีเงินเมอร์คิวรี)',
        angleLabel: 'ด้านหน้าเฉียง',
        imageUrl: '/assets/aistudio/S05_______2__38939105.jpg',
      },
      {
        id: 's05-silver-side',
        modelGroupId: 'deepal-s05',
        scope: 'exterior',
        colorId: 's05-ext-silver',
        colorName: 'Mercury Silver (สีเงินเมอร์คิวรี)',
        angleLabel: 'ด้านข้างตัวรถ',
        imageUrl: '/assets/aistudio/S05_______3__7990e309.jpg',
      },
      {
        id: 's05-silver-rear34',
        modelGroupId: 'deepal-s05',
        scope: 'exterior',
        colorId: 's05-ext-silver',
        colorName: 'Mercury Silver (สีเงินเมอร์คิวรี)',
        angleLabel: 'ด้านหลังเฉียง',
        imageUrl: '/assets/aistudio/S05_______4__e581f750.jpg',
      },

      // Ganymede Gray
      {
        id: 's05-gray-front',
        modelGroupId: 'deepal-s05',
        scope: 'exterior',
        colorId: 's05-ext-gray',
        colorName: 'Ganymede Gray (สีเทาแกนีมีด)',
        angleLabel: 'ด้านหน้าตรง',
        imageUrl: '/assets/aistudio/S05_____1694dd18.jpg',
      },
      {
        id: 's05-gray-front34',
        modelGroupId: 'deepal-s05',
        scope: 'exterior',
        colorId: 's05-ext-gray',
        colorName: 'Ganymede Gray (สีเทาแกนีมีด)',
        angleLabel: 'ด้านหน้าเฉียง',
        imageUrl: '/assets/aistudio/S05______2__a8a3b4f8.jpg',
      },
      {
        id: 's05-gray-rear34',
        modelGroupId: 'deepal-s05',
        scope: 'exterior',
        colorId: 's05-ext-gray',
        colorName: 'Ganymede Gray (สีเทาแกนีมีด)',
        angleLabel: 'ด้านหลังเฉียง',
        imageUrl: '/assets/aistudio/S05______3__88f6c3ea.jpg',
      },
      {
        id: 's05-gray-rear',
        modelGroupId: 'deepal-s05',
        scope: 'exterior',
        colorId: 's05-ext-gray',
        colorName: 'Ganymede Gray (สีเทาแกนีมีด)',
        angleLabel: 'ด้านหลังตรง',
        imageUrl: '/assets/aistudio/S05______4__21a90c77.jpg',
      },

      // Deep Space Black
      {
        id: 's05-black-front34',
        modelGroupId: 'deepal-s05',
        scope: 'exterior',
        colorId: 's05-ext-black',
        colorName: 'Deep Space Black (สีดำดีพสเปซ)',
        angleLabel: 'ด้านหน้าเฉียง',
        imageUrl: '/assets/aistudio/S05____747b8dd1.jpg',
      },
      {
        id: 's05-black-side',
        modelGroupId: 'deepal-s05',
        scope: 'exterior',
        colorId: 's05-ext-black',
        colorName: 'Deep Space Black (สีดำดีพสเปซ)',
        angleLabel: 'ด้านข้างตัวรถ',
        imageUrl: '/assets/aistudio/S05_____2__9a63423e.jpg',
      },
      {
        id: 's05-black-rear34',
        modelGroupId: 'deepal-s05',
        scope: 'exterior',
        colorId: 's05-ext-black',
        colorName: 'Deep Space Black (สีดำดีพสเปซ)',
        angleLabel: 'ด้านหลังเฉียง',
        imageUrl: '/assets/aistudio/S05_____3__54eec2cc.jpg',
      },
      {
        id: 's05-black-rear',
        modelGroupId: 'deepal-s05',
        scope: 'exterior',
        colorId: 's05-ext-black',
        colorName: 'Deep Space Black (สีดำดีพสเปซ)',
        angleLabel: 'ด้านหลังตรง',
        imageUrl: '/assets/aistudio/S05_____4__8f3384ce.jpg',
      },

      // Sky Blue
      {
        id: 's05-blue-front',
        modelGroupId: 'deepal-s05',
        scope: 'exterior',
        colorId: 's05-ext-blue',
        colorName: 'Sky Blue (สีฟ้าสกายบลู)',
        angleLabel: 'ด้านหน้าตรง',
        imageUrl: '/assets/aistudio/S05_____601d7333.jpg',
      },
      {
        id: 's05-blue-front34',
        modelGroupId: 'deepal-s05',
        scope: 'exterior',
        colorId: 's05-ext-blue',
        colorName: 'Sky Blue (สีฟ้าสกายบลู)',
        angleLabel: 'ด้านหน้าเฉียง',
        imageUrl: '/assets/aistudio/S05______2__9d99105f.jpg',
      },
      {
        id: 's05-blue-side',
        modelGroupId: 'deepal-s05',
        scope: 'exterior',
        colorId: 's05-ext-blue',
        colorName: 'Sky Blue (สีฟ้าสกายบลู)',
        angleLabel: 'ด้านข้างตัวรถ',
        imageUrl: '/assets/aistudio/S05______3__bf59b143.jpg',
      },
      {
        id: 's05-blue-rear',
        modelGroupId: 'deepal-s05',
        scope: 'exterior',
        colorId: 's05-ext-blue',
        colorName: 'Sky Blue (สีฟ้าสกายบลู)',
        angleLabel: 'ด้านหลังตรง',
        imageUrl: '/assets/aistudio/S05______4__43fe301b.jpg',
      },

      // Interior Black
      {
        id: 's05-int-black-cockpit',
        modelGroupId: 'deepal-s05',
        scope: 'interior',
        colorId: 's05-int-black',
        colorName: 'ภายในสีดำ (Black)',
        angleLabel: 'ฝั่งคนขับและแผงประตู',
        imageUrl: '/assets/aistudio/S05_________c8490f2d.jpg',
      },
      {
        id: 's05-int-black-seats',
        modelGroupId: 'deepal-s05',
        scope: 'interior',
        colorId: 's05-int-black',
        colorName: 'ภายในสีดำ (Black)',
        angleLabel: 'เบาะนั่งคู่หน้าและคอนโซลกลาง',
        imageUrl: '/assets/aistudio/S05__________2__0e7dfa78.jpg',
      },
      {
        id: 's05-int-black-console',
        modelGroupId: 'deepal-s05',
        scope: 'interior',
        colorId: 's05-int-black',
        colorName: 'ภายในสีดำ (Black)',
        angleLabel: 'หน้าจอกลางและพวงมาลัย',
        imageUrl: '/assets/aistudio/S05__________3__ad545ae1.jpg',
      },
      {
        id: 's05-int-black-dash',
        modelGroupId: 'deepal-s05',
        scope: 'interior',
        colorId: 's05-int-black',
        colorName: 'ภายในสีดำ (Black)',
        angleLabel: 'แผงคอนโซลหน้าเต็มมุมกว้าง',
        imageUrl: '/assets/aistudio/S05__________4__983c998a.jpg',
      },

      // Interior Orange
      {
        id: 's05-int-orange-door',
        modelGroupId: 'deepal-s05',
        scope: 'interior',
        colorId: 's05-int-orange',
        colorName: 'ภายในสีส้ม (Orange)',
        angleLabel: 'พวงมาลัยและแผงประตูสีส้ม',
        imageUrl: '/assets/aistudio/S05__________1f487f5a.jpg',
      },
      {
        id: 's05-int-orange-dash',
        modelGroupId: 'deepal-s05',
        scope: 'interior',
        colorId: 's05-int-orange',
        colorName: 'ภายในสีส้ม (Orange)',
        angleLabel: 'คอนโซลหน้าและหน้าจอกลาง',
        imageUrl: '/assets/aistudio/S05___________2__9919d23d.jpg',
      },
      {
        id: 's05-int-orange-rear',
        modelGroupId: 'deepal-s05',
        scope: 'interior',
        colorId: 's05-int-orange',
        colorName: 'ภายในสีส้ม (Orange)',
        angleLabel: 'เบาะนั่งห้องโดยสารตอนหลัง',
        imageUrl: '/assets/aistudio/S05___________3__fae5466b.jpg',
      },
      {
        id: 's05-int-orange-front',
        modelGroupId: 'deepal-s05',
        scope: 'interior',
        colorId: 's05-int-orange',
        colorName: 'ภายในสีส้ม (Orange)',
        angleLabel: 'เบาะนั่งคู่หน้าและคอนโซล',
        imageUrl: '/assets/aistudio/S05___________4__d09efcff.jpg',
      },
    ],
  },
  {
    id: 'changan-nevo-q05',
    brand: 'CHANGAN',
    name: 'CHANGAN NEVO Q05',
    subtitle: 'SUV ไฟฟ้าอัจฉริยะ · สีตัวถัง 5 สี · ห้องโดยสารสีดำ-เทาพร้อม Panoramic Sunroof',
    matchedModelIds: ['changan-nevo-q05'],
    exteriorColors: [
      {
        id: 'q05-ext-white',
        scope: 'exterior',
        nameEn: 'Moonlight White',
        nameTh: 'สีขาวมูนไลท์',
        swatchHex: '#F4F5F7',
        swatchBorderHex: '#CBD5E1',
        description: 'ขาวมุกสะอาดตา ตัดกับคิ้วซุ้มล้อและกระจกมองข้างสีดำ',
        coverImageUrl: '/assets/aistudio/Q05_____2__93f549e1.jpg',
      },
      {
        id: 'q05-ext-silver',
        scope: 'exterior',
        nameEn: 'Mercury Silver',
        nameTh: 'สีเงินเมอร์คิวรี',
        swatchHex: '#D5D8DC',
        swatchBorderHex: '#94A3B8',
        description: 'บรอนซ์เงินเรียบหรู ทันสมัย ดูแลรักษาง่าย',
        coverImageUrl: '/assets/aistudio/Q05_______3__454b8edf.jpg',
      },
      {
        id: 'q05-ext-pink',
        scope: 'exterior',
        nameEn: 'Aurora Pink',
        nameTh: 'สีชมพูออโรรา',
        swatchHex: '#D8B7B2',
        description: 'โรสโกลด์ชมพูเมทัลลิก หรูหราเป็นเอกลักษณ์',
        coverImageUrl: '/assets/aistudio/Q05______9174814e.jpg',
      },
      {
        id: 'q05-ext-black',
        scope: 'exterior',
        nameEn: 'Deep Space Black',
        nameTh: 'สีดำดีพสเปซ',
        swatchHex: '#1B1D22',
        description: 'ดำเงาคมเข้ม หรูหราทุกมุมมอง',
        coverImageUrl: '/assets/aistudio/Q05____034517c7.jpg',
      },
      {
        id: 'q05-ext-gray',
        scope: 'exterior',
        nameEn: 'Starlight Gray',
        nameTh: 'สีเทาสตาร์ไลท์',
        swatchHex: '#5A6069',
        description: 'เทาเข้มเมทัลลิก แข็งแกร่ง โฉบเฉี่ยว',
        coverImageUrl: '/assets/aistudio/Q05________2__02073b88.jpg',
      },
    ],
    interiorColors: [
      {
        id: 'q05-int-black',
        scope: 'interior',
        nameEn: 'Black',
        nameTh: 'ภายในสีดำ-เทาทูโทน',
        swatchHex: '#282B30',
        secondaryHex: '#9499A1',
        description: 'เบาะทูโทนดำ-เทาเดินด้ายเหลืองอ่อน พร้อมไฟ Ambient Light 256 สี และหลังคา Panoramic',
        coverImageUrl: '/assets/aistudio/Q05__________3__21816848.jpg',
      },
    ],
    photos: [
      // Moonlight White
      {
        id: 'q05-white-front',
        modelGroupId: 'changan-nevo-q05',
        scope: 'exterior',
        colorId: 'q05-ext-white',
        colorName: 'Moonlight White (สีขาวมูนไลท์)',
        angleLabel: 'ด้านหน้าตรง',
        imageUrl: '/assets/aistudio/Q05____3aa45f22.jpg',
      },
      {
        id: 'q05-white-front34',
        modelGroupId: 'changan-nevo-q05',
        scope: 'exterior',
        colorId: 'q05-ext-white',
        colorName: 'Moonlight White (สีขาวมูนไลท์)',
        angleLabel: 'ด้านหน้าเฉียง',
        imageUrl: '/assets/aistudio/Q05_____2__93f549e1.jpg',
      },
      {
        id: 'q05-white-side',
        modelGroupId: 'changan-nevo-q05',
        scope: 'exterior',
        colorId: 'q05-ext-white',
        colorName: 'Moonlight White (สีขาวมูนไลท์)',
        angleLabel: 'ด้านข้างตัวรถ',
        imageUrl: '/assets/aistudio/Q05_____4__4670cfc6.jpg',
      },
      {
        id: 'q05-white-rear34',
        modelGroupId: 'changan-nevo-q05',
        scope: 'exterior',
        colorId: 'q05-ext-white',
        colorName: 'Moonlight White (สีขาวมูนไลท์)',
        angleLabel: 'ด้านหลังเฉียง',
        imageUrl: '/assets/aistudio/Q05_____3__aa8b9da0.jpg',
      },

      // Mercury Silver
      {
        id: 'q05-silver-front',
        modelGroupId: 'changan-nevo-q05',
        scope: 'exterior',
        colorId: 'q05-ext-silver',
        colorName: 'Mercury Silver (สีเงินเมอร์คิวรี)',
        angleLabel: 'ด้านหน้าตรง',
        imageUrl: '/assets/aistudio/Q05______1feebd1d.jpg',
      },
      {
        id: 'q05-silver-front34',
        modelGroupId: 'changan-nevo-q05',
        scope: 'exterior',
        colorId: 'q05-ext-silver',
        colorName: 'Mercury Silver (สีเงินเมอร์คิวรี)',
        angleLabel: 'ด้านหน้าเฉียง',
        imageUrl: '/assets/aistudio/Q05_______3__454b8edf.jpg',
      },

      // Aurora Pink
      {
        id: 'q05-pink-front',
        modelGroupId: 'changan-nevo-q05',
        scope: 'exterior',
        colorId: 'q05-ext-pink',
        colorName: 'Aurora Pink (สีชมพูออโรรา)',
        angleLabel: 'ด้านหน้าตรง',
        imageUrl: '/assets/aistudio/Q05_______4__27908b7a.jpg',
      },
      {
        id: 'q05-pink-front34',
        modelGroupId: 'changan-nevo-q05',
        scope: 'exterior',
        colorId: 'q05-ext-pink',
        colorName: 'Aurora Pink (สีชมพูออโรรา)',
        angleLabel: 'ด้านหน้าเฉียง',
        imageUrl: '/assets/aistudio/Q05______9174814e.jpg',
      },
      {
        id: 'q05-pink-side',
        modelGroupId: 'changan-nevo-q05',
        scope: 'exterior',
        colorId: 'q05-ext-pink',
        colorName: 'Aurora Pink (สีชมพูออโรรา)',
        angleLabel: 'ด้านข้างตัวรถ',
        imageUrl: '/assets/aistudio/Q05_______3__b435ec35.jpg',
      },
      {
        id: 'q05-pink-rear34',
        modelGroupId: 'changan-nevo-q05',
        scope: 'exterior',
        colorId: 'q05-ext-pink',
        colorName: 'Aurora Pink (สีชมพูออโรรา)',
        angleLabel: 'ด้านหลังเฉียง',
        imageUrl: '/assets/aistudio/Q05_______2__825fbc03.jpg',
      },

      // Deep Space Black
      {
        id: 'q05-black-front',
        modelGroupId: 'changan-nevo-q05',
        scope: 'exterior',
        colorId: 'q05-ext-black',
        colorName: 'Deep Space Black (สีดำดีพสเปซ)',
        angleLabel: 'ด้านหน้าตรง',
        imageUrl: '/assets/aistudio/Q05_____2__898ac445.jpg',
      },
      {
        id: 'q05-black-front34',
        modelGroupId: 'changan-nevo-q05',
        scope: 'exterior',
        colorId: 'q05-ext-black',
        colorName: 'Deep Space Black (สีดำดีพสเปซ)',
        angleLabel: 'ด้านหน้าเฉียง',
        imageUrl: '/assets/aistudio/Q05____034517c7.jpg',
      },
      {
        id: 'q05-black-side',
        modelGroupId: 'changan-nevo-q05',
        scope: 'exterior',
        colorId: 'q05-ext-black',
        colorName: 'Deep Space Black (สีดำดีพสเปซ)',
        angleLabel: 'ด้านข้างตัวรถ',
        imageUrl: '/assets/aistudio/Q05_____4__78d9179f.jpg',
      },
      {
        id: 'q05-black-rear',
        modelGroupId: 'changan-nevo-q05',
        scope: 'exterior',
        colorId: 'q05-ext-black',
        colorName: 'Deep Space Black (สีดำดีพสเปซ)',
        angleLabel: 'ด้านหลังตรง',
        imageUrl: '/assets/aistudio/Q05_____3__31ff0eaf.jpg',
      },

      // Starlight Gray
      {
        id: 'q05-gray-front',
        modelGroupId: 'changan-nevo-q05',
        scope: 'exterior',
        colorId: 'q05-ext-gray',
        colorName: 'Starlight Gray (สีเทาสตาร์ไลท์)',
        angleLabel: 'ด้านหน้าตรง',
        imageUrl: '/assets/aistudio/Q05_______e9541412.jpg',
      },
      {
        id: 'q05-gray-front34',
        modelGroupId: 'changan-nevo-q05',
        scope: 'exterior',
        colorId: 'q05-ext-gray',
        colorName: 'Starlight Gray (สีเทาสตาร์ไลท์)',
        angleLabel: 'ด้านหน้าเฉียง',
        imageUrl: '/assets/aistudio/Q05________2__02073b88.jpg',
      },
      {
        id: 'q05-gray-side',
        modelGroupId: 'changan-nevo-q05',
        scope: 'exterior',
        colorId: 'q05-ext-gray',
        colorName: 'Starlight Gray (สีเทาสตาร์ไลท์)',
        angleLabel: 'ด้านข้างตัวรถ',
        imageUrl: '/assets/aistudio/Q05________4__0bd1221b.jpg',
      },
      {
        id: 'q05-gray-rear',
        modelGroupId: 'changan-nevo-q05',
        scope: 'exterior',
        colorId: 'q05-ext-gray',
        colorName: 'Starlight Gray (สีเทาสตาร์ไลท์)',
        angleLabel: 'ด้านหลังตรง',
        imageUrl: '/assets/aistudio/Q05________3__e4cc8b7a.jpg',
      },

      // Interior Two-tone Black/Gray
      {
        id: 'q05-int-cockpit',
        modelGroupId: 'changan-nevo-q05',
        scope: 'interior',
        colorId: 'q05-int-black',
        colorName: 'ภายในสีดำ-เทาทูโทน (Black)',
        angleLabel: 'คอนโซลหน้า จอกลาง & Ambient Light 256 สี',
        imageUrl: '/assets/aistudio/Q05__________3__21816848.jpg',
      },
      {
        id: 'q05-int-panoramic',
        modelGroupId: 'changan-nevo-q05',
        scope: 'interior',
        colorId: 'q05-int-black',
        colorName: 'ภายในสีดำ-เทาทูโทน (Black)',
        angleLabel: 'ห้องโดยสารมุมกว้างและหลังคากระจก Panoramic',
        imageUrl: '/assets/aistudio/Q05__________4__18c76c1d.jpg',
      },
      {
        id: 'q05-int-rear-seats',
        modelGroupId: 'changan-nevo-q05',
        scope: 'interior',
        colorId: 'q05-int-black',
        colorName: 'ภายในสีดำ-เทาทูโทน (Black)',
        angleLabel: 'เบาะนั่งห้องโดยสารตอนหลัง',
        imageUrl: '/assets/aistudio/Q05__________2__f385372d.jpg',
      },
      {
        id: 'q05-int-cargo',
        modelGroupId: 'changan-nevo-q05',
        scope: 'interior',
        colorId: 'q05-int-black',
        colorName: 'ภายในสีดำ-เทาทูโทน (Black)',
        angleLabel: 'พื้นที่เก็บสัมภาระท้ายรถ (พับเบาะหลัง)',
        imageUrl: '/assets/aistudio/Q05_________2f53b2c0.jpg',
      },
    ],
  },
  {
    id: 'deepal-new-s07',
    brand: 'DEEPAL',
    name: 'DEEPAL NEW S07',
    subtitle: 'Coupe SUV ไฟฟ้าพรีเมียม · สีตัวถัง 5 สี · ห้องโดยสาร 2 โทนสี',
    matchedModelIds: ['deepal-new-s07'],
    exteriorColors: [
      {
        id: 's07-ext-white',
        scope: 'exterior',
        nameEn: 'Comet White',
        nameTh: 'สีขาวโคเมท',
        swatchHex: '#F3F4F6',
        swatchBorderHex: '#CBD5E1',
        description: 'สีขาวมุกสว่างหรูหรา',
        coverImageUrl: '/assets/aistudio/Deepal_NewS07_ee08f943.jpg',
      },
      {
        id: 's07-ext-gray',
        scope: 'exterior',
        nameEn: 'Lunar Gray',
        nameTh: 'สีเทาลูนาร์',
        swatchHex: '#59636E',
        description: 'สีเทาเมทัลลิกทรงพลัง',
        coverImageUrl: '/assets/aistudio/Deepal_NewS07_ee08f943.jpg',
      },
      {
        id: 's07-ext-black',
        scope: 'exterior',
        nameEn: 'Eclipse Black',
        nameTh: 'สีดำอีคลิปส์',
        swatchHex: '#1F2329',
        description: 'สีดำเมทัลลิกเข้มขรึม',
        coverImageUrl: '/assets/aistudio/Deepal_NewS07_ee08f943.jpg',
      },
      {
        id: 's07-ext-green',
        scope: 'exterior',
        nameEn: 'Nebula Green',
        nameTh: 'สีเขียวเนบิวลา',
        swatchHex: '#84A39D',
        description: 'สีเขียวเมทัลลิกเอกลักษณ์ประจำรุ่น NEW S07',
        coverImageUrl: '/assets/aistudio/Deepal_NewS07_ee08f943.jpg',
      },
      {
        id: 's07-ext-orange',
        scope: 'exterior',
        nameEn: 'Sunset Orange',
        nameTh: 'สีส้มซันเซ็ต',
        swatchHex: '#DC6541',
        description: 'สีส้มสปอร์ตโดดเด่นสะดุดตา',
        coverImageUrl: '/assets/aistudio/Deepal_NewS07_ee08f943.jpg',
      },
    ],
    interiorColors: [
      {
        id: 's07-int-orange',
        scope: 'interior',
        nameEn: 'Orange',
        nameTh: 'ภายในสีส้ม (Orange)',
        swatchHex: '#C86D3E',
        secondaryHex: '#23252A',
        description: 'เบาะและคอนโซลโทนสีส้มพรีเมียมสไตล์ Yacht-wrap',
        coverImageUrl: '/assets/aistudio/Deepal_NewS07_ee08f943.jpg',
      },
      {
        id: 's07-int-black',
        scope: 'interior',
        nameEn: 'Black',
        nameTh: 'ภายในสีดำ (Black)',
        swatchHex: '#23252A',
        description: 'ห้องโดยสารโทนสีดำสปอร์ต เรียบหรูดูแลง่าย',
        coverImageUrl: '/assets/aistudio/Deepal_NewS07_ee08f943.jpg',
      },
    ],
    photos: [
      {
        id: 's07-overview-brochure',
        modelGroupId: 'deepal-new-s07',
        scope: 'exterior',
        colorId: 's07-ext-green',
        colorName: 'ตารางสีตัวถังและภายใน NEW S07',
        angleLabel: 'ภาพรวมสีภายนอก 5 สี และภายใน 2 สี',
        imageUrl: '/assets/aistudio/Deepal_NewS07_ee08f943.jpg',
      },
    ],
  },
  {
    id: 'changan-lumin',
    brand: 'CHANGAN',
    name: 'CHANGAN LUMIN',
    subtitle: 'City EV สุดน่ารัก · สีตัวถัง 5 สีพาสเทล · ห้องโดยสาร 2 โทนสี',
    matchedModelIds: ['changan-lumin'],
    exteriorColors: [
      {
        id: 'lumin-ext-white',
        scope: 'exterior',
        nameEn: 'Mist White',
        nameTh: 'สีขาว Mist White',
        swatchHex: '#F2F4F6',
        swatchBorderHex: '#CBD5E1',
        description: 'ขาวมินิมอลน่ารักขับได้ทุกวัน',
        coverImageUrl: '/assets/aistudio/LUIMN_DC_e310b11d.jpg',
      },
      {
        id: 'lumin-ext-gray',
        scope: 'exterior',
        nameEn: 'Magpie Gray',
        nameTh: 'สีเทา Magpie Gray',
        swatchHex: '#B6BAB3',
        description: 'เทาอุ่นละมุนตา สไตล์คลาสสิก',
        coverImageUrl: '/assets/aistudio/LUIMN_DC_e310b11d.jpg',
      },
      {
        id: 'lumin-ext-yellow',
        scope: 'exterior',
        nameEn: 'Wheat Yellow',
        nameTh: 'สีเหลืองครีม Wheat Yellow',
        swatchHex: '#EDE6BE',
        description: 'เหลืองครีมพาสเทล อบอุ่นสดใส',
        coverImageUrl: '/assets/aistudio/LUIMN_DC_e310b11d.jpg',
      },
      {
        id: 'lumin-ext-pink',
        scope: 'exterior',
        nameEn: 'Sakura Pink',
        nameTh: 'สีชมพู Sakura Pink',
        swatchHex: '#E5CED0',
        description: 'ชมพูซากุระ ละมุนน่ารัก',
        coverImageUrl: '/assets/aistudio/LUIMN_DC_e310b11d.jpg',
      },
      {
        id: 'lumin-ext-green',
        scope: 'exterior',
        nameEn: 'Moss Green',
        nameTh: 'สีเขียว Moss Green',
        swatchHex: '#A7D8B6',
        description: 'เขียวพาสเทลสดชื่น สีซิกเนเจอร์ LUMIN',
        coverImageUrl: '/assets/aistudio/LUIMN_DC_e310b11d.jpg',
      },
    ],
    interiorColors: [
      {
        id: 'lumin-int-light-orange',
        scope: 'interior',
        nameEn: 'Light Gray - Orange',
        nameTh: 'สีเทาอ่อนตัดส้ม',
        swatchHex: '#D1D5DB',
        secondaryHex: '#E6833A',
        description: 'ห้องโดยสารทูโทนเทาอ่อนแต่งแถบสีส้มสดใส',
        coverImageUrl: '/assets/aistudio/LUIMN_DC_e310b11d.jpg',
      },
      {
        id: 'lumin-int-gray-black',
        scope: 'interior',
        nameEn: 'Gray - Black',
        nameTh: 'สีเทาตัดดำ',
        swatchHex: '#4B5563',
        secondaryHex: '#1F2937',
        description: 'ห้องโดยสารโทนเทา-ดำเรียบง่าย ดูแลสะดวก',
        coverImageUrl: '/assets/aistudio/LUIMN_DC_e310b11d.jpg',
      },
    ],
    photos: [
      {
        id: 'lumin-overview-brochure',
        modelGroupId: 'changan-lumin',
        scope: 'exterior',
        colorId: 'lumin-ext-green',
        colorName: 'ตารางสีตัวถังและภายใน LUMIN',
        angleLabel: 'ภาพรวมสีภายนอก 5 สี และภายใน 2 สี',
        imageUrl: '/assets/aistudio/LUIMN_DC_e310b11d.jpg',
      },
    ],
  },
];

export function matchGalleryModelForTrimModelId(modelId: string): string {
  const matched = VEHICLE_GALLERY_MODELS.find((m) =>
    m.matchedModelIds.includes(modelId)
  );
  return matched ? matched.id : VEHICLE_GALLERY_MODELS[0].id;
}

export function buildVehicleGalleryLineMessage(params: {
  modelName: string;
  selectedColors: string[];
  photoCount: number;
  politeSuffix: string;
}): string {
  const { modelName, selectedColors, photoCount, politeSuffix } = params;
  const suffix = politeSuffix ? ` ${politeSuffix}` : '';
  const colorLine =
    selectedColors.length > 0
      ? `สีที่ส่งให้ชม: ${selectedColors.join(', ')}\n`
      : '';
  return [
    `ส่งภาพประกอบตัวรถรุ่น ${modelName} ให้รับชมเพิ่มเติม${suffix}`,
    colorLine.trim(),
    `จำนวนภาพที่แนบ: ${photoCount} ภาพ`,
    `หากต้องการดูมุมเพิ่มเติมหรือนัดเข้าชมรถจริง/ทดลองขับ แจ้งวันเวลาที่สะดวกได้เลย${suffix}`,
  ]
    .filter(Boolean)
    .join('\n');
}
