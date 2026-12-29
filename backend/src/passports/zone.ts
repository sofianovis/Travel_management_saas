/**
 * Finds the two machine-readable lines in a photo, whatever the tilt (up to
 * about 20 degrees), the shadows and the space around the passport.
 *
 * They are the only two long, thin, parallel strips of dense dark strokes one
 * line apart. So: mark the pixels darker than their surroundings, smear them
 * sideways so that each printed line becomes one shape, measure the shapes
 * and keep the best pair. This is what lets the text reader see only those
 * two lines, straight and at the right size; given the whole page it reads
 * almost nothing.
 */

/** A greyscale image, one byte per pixel. */
export interface GreyImage {
  data: Uint8Array;
  width: number;
  height: number;
}

/** The zone, in pixels of the image it was found in. */
export interface Zone {
  /** Middle of the zone, halfway between the two lines. */
  centreX: number;
  centreY: number;
  /** Tilt: how far a line goes down for each pixel to the right. */
  slope: number;
  /** Horizontal extent of the longer line. */
  length: number;
  /** Distance between the two lines. */
  gap: number;
  /** Longer and more even is better; to compare two orientations of a photo. */
  score: number;
}

/** The sizes below are for this width: scale the photo to it first. */
export const ZONE_IMAGE_WIDTH = 1000;

/** One printed line, as a smeared shape. */
interface Strip {
  x: number;
  y: number;
  slope: number;
  length: number;
  thickness: number;
  left: number;
  right: number;
}

export function findZone(image: GreyImage): Zone | null {
  const strips = findStrips(smear(darkStrokes(image)), image.width, image.height);
  return bestPair(strips) ?? touchingPair(strips);
}

/** Sums of every rectangle from the top left corner, so that any average costs four reads. */
function rectangleSums(values: Uint8Array, width: number, height: number) {
  const row = width + 1;
  const sums = new Float64Array(row * (height + 1));
  for (let y = 0; y < height; y++) {
    let line = 0;
    for (let x = 0; x < width; x++) {
      line += values[y * width + x];
      sums[(y + 1) * row + x + 1] = sums[y * row + x + 1] + line;
    }
  }
  /** Average over the rectangle around (x, y), cut at the edges of the image. */
  return (x: number, y: number, halfWidth: number, halfHeight: number) => {
    const left = Math.max(0, x - halfWidth);
    const top = Math.max(0, y - halfHeight);
    const right = Math.min(width, x + halfWidth + 1);
    const bottom = Math.min(height, y + halfHeight + 1);
    const sum = sums[bottom * row + right] - sums[top * row + right] - sums[bottom * row + left] + sums[top * row + left];
    return sum / ((right - left) * (bottom - top));
  };
}

/** 1 where a pixel is clearly darker than the 25 x 25 pixels around it: shadows do not matter. */
function darkStrokes({ data, width, height }: GreyImage): GreyImage {
  const average = rectangleSums(data, width, height);
  const dark = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) dark[y * width + x] = data[y * width + x] < average(x, y, 12, 12) * 0.87 ? 1 : 0;
  }
  return { data: dark, width, height };
}

/** 1 where the dark strokes are dense in a wide, flat window: the letters of a line join. */
function smear({ data, width, height }: GreyImage): Uint8Array {
  const density = rectangleSums(data, width, height);
  const joined = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) joined[y * width + x] = density(x, y, 14, 1) > 0.16 ? 1 : 0;
  }
  return joined;
}

/** The connected shapes that are long, thin and nearly level. */
function findStrips(joined: Uint8Array, width: number, height: number): Strip[] {
  const seen = new Uint8Array(width * height);
  const strips: Strip[] = [];
  const stack: number[] = [];
  const visit = (i: number) => {
    if (joined[i] && !seen[i]) {
      seen[i] = 1;
      stack.push(i);
    }
  };

  for (let start = 0; start < joined.length; start++) {
    visit(start);
    if (stack.length === 0) continue;
    let [n, sumX, sumY, sumXX, sumXY, sumYY, left, right] = [0, 0, 0, 0, 0, 0, width, 0];
    while (stack.length > 0) {
      const i = stack.pop()!;
      const x = i % width;
      const y = Math.floor(i / width);
      n++;
      sumX += x;
      sumY += y;
      sumXX += x * x;
      sumXY += x * y;
      sumYY += y * y;
      left = Math.min(left, x);
      right = Math.max(right, x);
      if (x > 0) visit(i - 1);
      if (x < width - 1) visit(i + 1);
      if (y > 0) visit(i - width);
      if (y < height - 1) visit(i + width);
    }

    const length = right - left;
    if (length < width * 0.2) continue;
    // The straight line through the shape (least squares), then how far the shape spreads from it.
    const x = sumX / n;
    const y = sumY / n;
    const varianceX = sumXX / n - x * x;
    const slope = (sumXY / n - x * y) / varianceX;
    const spread = sumYY / n - y * y - slope * slope * varianceX;
    const thickness = Math.sqrt(12 * Math.max(spread, 0.1)); // of a rectangle with this variance
    if (Math.abs(slope) <= 0.38 && length / thickness >= 8) strips.push({ x, y, slope, length, thickness, left, right });
  }
  return strips;
}

/** Two parallel strips, one under the other, at the distance the two lines have for their length. */
function bestPair(strips: Strip[]): Zone | null {
  let best: Zone | null = null;
  const heightAt = (strip: Strip, x: number) => strip.y + strip.slope * (x - strip.x);
  for (const upper of strips) {
    for (const lower of strips) {
      if (upper === lower) continue;
      const x = (upper.x + lower.x) / 2;
      const gap = heightAt(lower, x) - heightAt(upper, x);
      const longest = Math.max(upper.length, lower.length);
      if (gap < 6 || gap < longest * 0.02 || gap > longest * 0.075 || Math.abs(upper.slope - lower.slope) > 0.06) continue;
      const score = Math.min(upper.length, lower.length) + 0.3 * longest;
      if (best && score <= best.score) continue;
      // A reflection may cut one line short: the two together show where the zone starts and ends.
      const left = Math.min(upper.left, lower.left);
      const right = Math.max(upper.right, lower.right);
      const centreX = (left + right) / 2;
      best = {
        centreX,
        centreY: (heightAt(upper, centreX) + heightAt(lower, centreX)) / 2,
        slope: (upper.slope + lower.slope) / 2,
        length: right - left,
        gap,
        score,
      };
    }
  }
  return best;
}

/** In a small or blurred photo both lines may touch and make one strip, twice as thick. */
function touchingPair(strips: Strip[]): Zone | null {
  const longest = strips.filter((s) => s.length / s.thickness < 26).sort((a, b) => b.length - a.length)[0];
  if (!longest) return null;
  // A lower score than any real pair of the same length.
  return { centreX: longest.x, centreY: longest.y, slope: longest.slope, length: longest.length, gap: longest.thickness / 2, score: longest.length / 2 };
}
