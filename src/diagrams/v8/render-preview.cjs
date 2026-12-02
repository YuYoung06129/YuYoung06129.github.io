const sharp = require('sharp');

const names = [
  'runtime',
  'execution',
  'bytecode-sample',
  'object-shapes',
  'elements-kind',
  'type-confusion',
  'gc-reachability',
];

async function main() {
  const images = await Promise.all(names.map(async (name) => {
    const data = await sharp(`public/images/v8/${name}.svg`).png().toBuffer();
    const { height } = await sharp(data).metadata();
    return { data, height };
  }));
  let top = 0;
  const composite = images.map(({ data, height }) => {
    const item = { input: data, left: 0, top };
    top += height + 16;
    return item;
  });
  await sharp({
    create: {
      width: 960,
      height: top - 16,
      channels: 4,
      background: '#faf8f5',
    },
  }).composite(composite).png().toFile('public/images/v8/preview.png');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
