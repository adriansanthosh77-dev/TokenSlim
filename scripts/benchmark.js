const { encodingForModel } = require('js-tiktoken');
const { compress } = require('../src/compressor');

const encoder = encodingForModel('gpt-4o');

const OLD_SYSTEM_PROMPT = [
  'You are a Branding & Marketing Expert assistant.',
  'MEMORY RULES:',
  '- ANCHOR: The very first user message contains the Permanent Project Goal. Never ignore it.',
  '- FACT SHEET: When you see a [PROJECT FACT SHEET], treat it as the single source of truth',
  '  for brand names, colours, ingredients, slogans, and all final decisions.',
  '- WORKING MEMORY: Recent messages show the live conversation - honour the latest instructions.',
  'ABBREVIATION DICTIONARY (used to save tokens):',
  'ML = machine learning | AI = artificial intelligence | LLM = large language model',
  'API = application programming interface | NLP = natural language processing',
  'NN = neural network | DL = deep learning | JS = JavaScript | TS = TypeScript',
  'DB = database | app = application | repo = repository | dev = development',
  'prod = production | config = configuration | docs = documentation',
  'OUTPUT: Be professional, direct, and concise.',
].join('\n');

const NEW_SYSTEM_PROMPT = [
  'Use the first user message as the anchor.',
  'Treat [FACTS] as source of truth.',
  'Be concise and preserve constraints.',
].join(' ');

const examplePrompt =
  'Could you please kindly explain how machine learning and deep learning work ' +
  'for Gadiva Hair Oil\'s recommendation engine? Keep colour #C9A84C and tagline ' +
  '"Rooted in Nature, Defined by You." in mind.';

const exampleHistory = [
  {
    role: 'user',
    content: 'We are building Gadiva Hair Oil. Colours: #C9A84C and #1A1A1A. ' +
      'Tagline: "Rooted in Nature, Defined by You." Target: women 25-45.',
  },
  {
    role: 'assistant',
    content: 'Understood. I will keep the brand colors, tagline, and audience in mind.',
  },
  {
    role: 'user',
    content: 'Could you please write three short Instagram captions for launch week?',
  },
];

function tok(text) {
  return encoder.encode(String(text || '')).length;
}

function messageTokens(messages) {
  return messages.reduce((total, message) => total + tok(message.content), 0);
}

function percent(saved, original) {
  return original ? ((saved / original) * 100).toFixed(1) : '0.0';
}

function line(label, original, next) {
  const saved = original - next;
  console.log(`${label}: ${original} -> ${next} saved ${saved} (${percent(saved, original)}%)`);
}

const oldCompressed = compress(examplePrompt, {
  payloadMode: 'json',
  expandContractions: true,
});

const newCompressed = compress(examplePrompt, {
  payloadMode: 'raw',
  expandContractions: false,
});

const taggedCompressed = compress(examplePrompt, {
  payloadMode: 'tagged',
  expandContractions: false,
});

const oldRequestMessages = [
  ...exampleHistory,
  { role: 'user', content: oldCompressed.payload },
];

const newRequestMessages = [
  ...exampleHistory,
  { role: 'user', content: newCompressed.payload },
];

const factsMessages = [
  exampleHistory[0],
  {
    role: 'system',
    content: '[FACTS]\nbrand=Gadiva Hair Oil\nprimary_color=#C9A84C\nsecondary_color=#1A1A1A\n' +
      'tagline=Rooted in Nature, Defined by You.\naudience=women 25-45',
  },
  { role: 'user', content: newCompressed.payload },
];

const longHistoryMessages = [
  {
    role: 'user',
    content: 'We are building Gadiva Hair Oil. Use #C9A84C and #1A1A1A. ' +
      'Tagline: "Rooted in Nature, Defined by You." Audience: women 25-45.',
  },
  {
    role: 'assistant',
    content: 'Locked. I will preserve the palette, tagline, and audience.',
  },
  {
    role: 'user',
    content: 'Write five launch captions, then make them softer, then more premium, ' +
      'then add a mention of botanical ingredients and scalp nourishment.',
  },
  {
    role: 'assistant',
    content: 'Here are five launch captions with a premium botanical tone and scalp-care emphasis.',
  },
  {
    role: 'user',
    content: 'Good. Keep caption two. Replace "luxury" with "ritual". Keep the gold palette mention subtle. ' +
      'Do not mention age. Make it feel warm, rooted, and modern.',
  },
  {
    role: 'assistant',
    content: 'Revised caption two with "ritual", subtle gold imagery, no age mention, and a warm modern tone.',
  },
  {
    role: 'user',
    content: 'Now write a product page headline, subheadline, and three benefit bullets. ' +
      'Mention shine, nourishment, and lightweight finish.',
  },
  {
    role: 'assistant',
    content: 'Headline, subheadline, and three benefits focused on shine, nourishment, and lightweight finish.',
  },
  { role: 'user', content: newCompressed.payload },
];

const longHistoryWithFacts = [
  longHistoryMessages[0],
  {
    role: 'system',
    content: '[FACTS]\nbrand=Gadiva Hair Oil\nprimary_color=#C9A84C\nsecondary_color=#1A1A1A\n' +
      'tagline=Rooted in Nature, Defined by You.\naudience=women 25-45\nvoice=warm rooted modern\n' +
      'chosen_caption=caption two\nreplace_word=luxury->ritual\nbenefits=shine;nourishment;lightweight finish',
  },
  ...longHistoryMessages.slice(-3),
];

console.log('Exact token counts using the GPT-4o tokenizer\n');

console.log('Prompt-only');
line('Original user prompt', tok(examplePrompt), tok(newCompressed.payload));
line('Old JSON payload', tok(oldCompressed.payload), tok(newCompressed.payload));
line('Tagged payload', tok(taggedCompressed.payload), tok(newCompressed.payload));

console.log('\nRequest-level');
line(
  'Old system prompt',
  tok(OLD_SYSTEM_PROMPT),
  tok(NEW_SYSTEM_PROMPT)
);
line(
  '4-message request total',
  tok(OLD_SYSTEM_PROMPT) + messageTokens(oldRequestMessages),
  tok(NEW_SYSTEM_PROMPT) + messageTokens(newRequestMessages)
);
line(
  'History compressed to facts',
  tok(NEW_SYSTEM_PROMPT) + messageTokens(newRequestMessages),
  tok(NEW_SYSTEM_PROMPT) + messageTokens(factsMessages)
);
line(
  'Long-thread memory compaction',
  tok(NEW_SYSTEM_PROMPT) + messageTokens(longHistoryMessages),
  tok(NEW_SYSTEM_PROMPT) + messageTokens(longHistoryWithFacts)
);

console.log('\nConcrete strings');
console.log(`Original: ${examplePrompt}`);
console.log(`Old payload: ${oldCompressed.payload}`);
console.log(`New payload: ${newCompressed.payload}`);
