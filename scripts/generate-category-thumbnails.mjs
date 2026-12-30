// Generates square category thumbnails for the customer menu as WebP files in public/categories/.
// Photos come from Gemini and are cached in scripts/category-photos/;
// pass --regenerate-photos to request fresh ones.
// Usage: node --env-file=.env.local scripts/generate-category-thumbnails.mjs [--regenerate-photos]
import sharp from 'sharp';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const OUT_DIR = join(process.cwd(), 'public', 'categories');
const PHOTO_DIR = join(process.cwd(), 'scripts', 'category-photos');
const GEMINI_IMAGE_MODEL = 'gemini-3.1-flash-image';
const REGENERATE_PHOTOS = process.argv.includes('--regenerate-photos');
const SIZE = 320;

// Shared look so the thumbnails read as one set and match the menu banners
const STYLE =
  'Professional food photograph, close-up, the food fills most of the frame and is centred. ' +
  'Dark rustic wooden table, warm moody lighting, burgundy and beige tones. ' +
  'Square composition. No text, no logos, no people, no hands.';

// File names match the slugs in components/CategoryThumbnails.tsx
const categories = [
  {
    slug: 'ghee-roast-dosas',
    prompt: 'A golden, crisp South Indian ghee roast dosa rolled into a cone, glistening with ghee, on a banana leaf with small steel bowls of coconut chutney and sambar.',
  },
  {
    slug: 'sponge-dosas',
    prompt: 'Exactly two soft South Indian sponge dosas, overlapping, on a banana leaf. They are pale white and thick with a porous, honeycomb top full of small holes and only faintly golden edges, matching the reference photo. Small bowls of sambar and coconut chutney beside them.',
    // Photo of the cafe's own sponge dosa so Gemini matches how it actually looks
    referenceImage: 'scripts/category-references/sponge-dosas.jpg',
  },
  {
    slug: 'millet-dosas',
    prompt: 'A lacy, reddish-brown millet ragi dosa folded over yellow potato masala on a banana leaf, with a small steel bowl of coconut chutney.',
  },
  {
    slug: 'tiffins',
    prompt: 'A South Indian tiffin plate: two soft white idlis and a crisp golden medu vada on a banana leaf on a steel plate, with small steel bowls of sambar and coconut chutney.',
  },
  {
    slug: 'idly-fries',
    prompt: 'A bowl of crispy fried mini idly pieces tossed in red spicy podi masala with curry leaves and chopped coriander.',
  },
  {
    slug: 'uthappams',
    prompt: 'A thick round South Indian uthappam topped with chopped onion, tomato, green chilli and coriander, on a banana leaf with coconut chutney.',
  },
  {
    slug: 'sweets',
    prompt: 'South Indian sweets: a hammered copper bowl of golden chakkara pongal topped with cashews and raisins, beside a small bowl of orange rava kesari with cashews.',
  },
  {
    slug: 'beverages',
    prompt: 'Frothy South Indian filter coffee in a traditional brass tumbler and dabarah set, beside a tall glass of chilled spiced buttermilk with curry leaves.',
  },
  {
    slug: 'add-ons',
    prompt: 'Small steel bowls of add-ons for dosa: a bowl of grated cheese, a bowl of red podi chutney powder with ghee, and a bowl of coconut chutney.',
  },
];

function referencePart(category) {
  if (!category.referenceImage) return [];
  const data = readFileSync(join(process.cwd(), category.referenceImage)).toString('base64');
  return [{ inlineData: { mimeType: 'image/jpeg', data } }];
}

async function getPhoto(category) {
  const file = join(PHOTO_DIR, `${category.slug}.jpg`);
  if (existsSync(file) && !REGENERATE_PHOTOS) return readFileSync(file);

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('GEMINI_API_KEY is not set (run with --env-file=.env.local)');

  console.log(`… generating photo for ${category.slug} with ${GEMINI_IMAGE_MODEL}`);
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_IMAGE_MODEL}:generateContent`,
    {
      method: 'POST',
      headers: { 'x-goog-api-key': apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [...referencePart(category), { text: `${category.prompt} ${STYLE}` }] }],
        generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: '1:1' } },
      }),
    }
  );
  const data = await res.json();
  if (data.error) throw new Error(`Gemini error ${data.error.code}: ${data.error.message}`);

  const image = data.candidates?.[0]?.content?.parts?.find((part) => part.inlineData);
  if (!image) throw new Error(`Gemini returned no image for ${category.slug}`);

  const buffer = Buffer.from(image.inlineData.data, 'base64');
  mkdirSync(PHOTO_DIR, { recursive: true });
  writeFileSync(file, buffer);
  return buffer;
}

mkdirSync(OUT_DIR, { recursive: true });

for (const category of categories) {
  const file = join(OUT_DIR, `${category.slug}.webp`);
  await sharp(await getPhoto(category))
    .resize(SIZE, SIZE, { fit: 'cover' })
    .webp({ quality: 80 })
    .toFile(file);
  console.log(`✓ ${file}`);
}
