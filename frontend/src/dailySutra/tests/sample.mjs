// Small made-up text for the tests. The real text lives in entries.json.
const sanskrit = [
  ['अथ योगानुशासनम्', 'atha yogānuśāsanam'],
  ['योगश्चित्तवृत्तिनिरोधः', 'yogaś cittavṛttinirodhaḥ'],
  ['तदा द्रष्टुः स्वरूपेऽवस्थानम्', "tadā draṣṭuḥ svarūpe 'vasthānam"],
];

export const sampleData = () => ({
  startDate: '2027-03-10',
  entries: sanskrit.map(([devanagari, iast], i) => ({
    slug: `1.${i + 1}`,
    devanagari,
    iast,
    meaning: `Sample meaning ${i + 1}.`,
    context: `Sample context ${i + 1}.`,
    ...(i === 1 && { example: 'Sample example 2.' }),
    approved: false,
  })),
});

export const sampleReview = () =>
  Object.fromEntries(
    sanskrit.map((_, i) => [
      `1.${i + 1}`,
      {
        gloss: [{ word: `word${i + 1}`, sense: `sense ${i + 1}` }],
        pointers: `Pointer note ${i + 1}.`,
        sources: [
          { name: 'Source A', ref: `1.${i + 1}`, url: 'https://example.org/a' },
          { name: 'Source B', ref: `I.${i + 1}`, url: 'https://example.org/b' },
        ],
        readingsDiffer: i === 1 ? { answer: 'yes', note: 'Readers differ here.' } : { answer: 'no', note: '' },
      },
    ]),
  );
