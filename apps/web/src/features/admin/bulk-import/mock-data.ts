export const SAMPLE_TOPICS = [
  {
    id: 'topic-1',
    title: 'Động vật quen thuộc (Mới)',
    slug: 'dong-vat-quen-thuoc',
    cefrLevel: 'A1',
    description:
      'Bộ từ vựng cơ bản về các con vật quen thuộc trong đời sống thường ngày.',
  },
  {
    id: 'topic-2',
    title: 'Everyday Objects',
    slug: 'everyday-objects',
    cefrLevel: 'A1',
    description: 'Learn five familiar objects.',
  },
  {
    id: 'topic-3',
    title: 'Ẩm thực & Bữa ăn',
    slug: 'am-thuc-bua-an',
    cefrLevel: 'A2',
    description: 'Từ vựng các món ăn, đồ uống và thói quen ăn uống hằng ngày.',
  },
];

export const SAMPLE_CSV_TEMPLATE = `headword,meaningVi,cefrLevel,ipa,partOfSpeech,exampleSentence,exampleTranslationVi
apple,quả táo,A1,/ˈæp.əl/,noun,She ate a red apple for breakfast.,Cô ấy ăn một quả táo đỏ cho bữa sáng.
book,quyển sách,A1,/bʊk/,noun,He is reading an interesting book.,Anh ấy đang đọc một quyển sách thú vị.
banana,quả chuối,A1,/bəˈnæn.ə/,noun,Monkeys love sweet bananas.,Lũ khỉ thích chuối ngọt.
cat,con mèo,A1,/kæt/,noun,The small cat is sleeping on the mat.,Chú mèo nhỏ đang ngủ trên tấm thảm.
dog,con chó,A1,/dɒɡ/,noun,The dog barked loudly at night.,Con chó sủa to trong đêm.
elephant,con voi,A1,/ˈel.ɪ.fənt/,noun,An elephant has large ears.,Con voi có đôi tai to.
flower,bông hoa,A1,/ˈflaʊ.ər/,noun,She gave him a fresh red flower.,Cô ấy tặng anh ấy một bông hoa đỏ tươi.
house,ngôi nhà,A1,/haʊs/,noun,They live in a beautiful house.,Họ sống trong một ngôi nhà đẹp.
water,nước uống,A1,/ˈwɔː.tər/,noun,Drink plenty of fresh water every day.,Hãy uống nhiều nước lọc mỗi ngày.
tree,cây cối,A1,/triː/,noun,Birds are singing in the old tree.,Chim chóc đang hót trên ngọn cây già.`;

export const SAMPLE_JSON_TEMPLATE = JSON.stringify(
  [
    {
      headword: 'apple',
      meaningVi: 'quả táo',
      cefrLevel: 'A1',
      ipa: '/ˈæp.əl/',
      partOfSpeech: 'noun',
      exampleSentence: 'She ate a red apple for breakfast.',
      exampleTranslationVi: 'Cô ấy ăn một quả táo đỏ cho bữa sáng.',
    },
    {
      headword: 'book',
      meaningVi: 'quyển sách',
      cefrLevel: 'A1',
      ipa: '/bʊk/',
      partOfSpeech: 'noun',
      exampleSentence: 'He is reading an interesting book.',
      exampleTranslationVi: 'Anh ấy đang đọc một quyển sách thú vị.',
    },
    {
      headword: 'banana',
      meaningVi: 'quả chuối',
      cefrLevel: 'A1',
      ipa: '/bəˈnæn.ə/',
      partOfSpeech: 'noun',
      exampleSentence: 'Monkeys love sweet bananas.',
      exampleTranslationVi: 'Lũ khỉ thích chuối ngọt.',
    },
    {
      headword: 'cat',
      meaningVi: 'con mèo',
      cefrLevel: 'A1',
      ipa: '/kæt/',
      partOfSpeech: 'noun',
      exampleSentence: 'The small cat is sleeping on the mat.',
      exampleTranslationVi: 'Chú mèo nhỏ đang ngủ trên tấm thảm.',
    },
    {
      headword: 'dog',
      meaningVi: 'con chó',
      cefrLevel: 'A1',
      ipa: '/dɒɡ/',
      partOfSpeech: 'noun',
      exampleSentence: 'The dog barked loudly at night.',
      exampleTranslationVi: 'Con chó sủa to trong đêm.',
    },
  ],
  null,
  2,
);
