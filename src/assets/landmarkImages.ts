import spot1 from './namsan/spot-1.jpg?inline';
import spot2 from './namsan/spot-2.jpg?inline';
import spot3 from './namsan/spot-3.jpg?inline';
import spot4 from './namsan/spot-4.jpg?inline';
import spot5 from './namsan/spot-5.jpg?inline';
import spot6 from './namsan/spot-6.jpg?inline';
import spot7 from './namsan/spot-7.jpg?inline';
import spot8 from './namsan/spot-8.jpg?inline';
import spot9 from './namsan/spot-9.jpg?inline';

const LANDMARK_IMAGES: Record<number, string> = {
  1: spot1,
  2: spot2,
  3: spot3,
  4: spot4,
  5: spot5,
  6: spot6,
  7: spot7,
  8: spot8,
  9: spot9,
};

export function getLandmarkImageUrl(order: number): string {
  return LANDMARK_IMAGES[order] ?? spot1;
}
