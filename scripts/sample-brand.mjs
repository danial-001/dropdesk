import sharp from 'sharp';

const { data, info } = await sharp('brand/dropdesk-product-identity.webp').removeAlpha().raw().toBuffer({ resolveWithObject: true });
for (const [label, x, y] of [
  ['navy frame', 10, 115], ['warm canvas', 740, 193], ['cream', 608, 778],
  ['lime', 728, 778], ['sky', 844, 778], ['navy 700', 967, 778],
]) {
  const index = (y * info.width + x) * info.channels;
  console.log(`${label}: #${data.subarray(index, index + 3).toString('hex')}`);
}
