import { CORNER_RADIUS, type Look } from './config';

/** A see-through card with a thin edge, as solid and as round as chosen. */
export const cardStyle = (look: Look) => ({
  backgroundColor: `rgba(255,255,255,${(0.04 + look.solid * 0.26).toFixed(2)})`,
  borderWidth: 1,
  borderColor: 'rgba(255,255,255,0.18)',
  borderRadius: CORNER_RADIUS[look.corners],
});
