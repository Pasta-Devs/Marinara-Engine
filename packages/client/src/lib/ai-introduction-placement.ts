// Where a card of the introduction (#11696) stands: beside the control it points at, off the window that control is in

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Between the card and what it points at: room for the ring and its glow. */
const GAP = 20;

const right = (box: Box) => box.left + box.width;
const bottom = (box: Box) => box.top + box.height;
const middle = (box: Box) => ({ x: box.left + box.width / 2, y: box.top + box.height / 2 });

function overlap(a: Box, b: Box): number {
  const width = Math.min(right(a), right(b)) - Math.max(a.left, b.left);
  const height = Math.min(bottom(a), bottom(b)) - Math.max(a.top, b.top);
  return width > 0 && height > 0 ? width * height : 0;
}

/**
 * @param stage the part of the screen a card may stand in: below the top bar, above the keyboard, clear of the notch
 * @param card the card's size
 * @param control what it points at, or null for the middle of the stage
 * @param around the window or menu the control is in, which the card leaves free where there is room
 * @param docked an upright phone: the card is as wide as the stage, so it goes above or below
 */
export function placeIntroductionCard(
  stage: Box,
  card: { width: number; height: number },
  control: Box | null,
  around: Box | null,
  docked: boolean,
): { left: number; top: number } {
  const inStage = ({ left, top }: { left: number; top: number }) => ({
    left: Math.max(stage.left, Math.min(left, right(stage) - card.width)),
    top: Math.max(stage.top, Math.min(top, bottom(stage) - card.height)),
  });
  const center = inStage({
    left: stage.left + (stage.width - card.width) / 2,
    top: stage.top + (stage.height - card.height) / 2,
  });
  if (!control) return center;

  const at = middle(control);
  const spots = [around, control].flatMap((box) => {
    if (!box) return [];
    const aboveOrBelow = [
      { left: at.x - card.width / 2, top: bottom(box) + GAP },
      { left: at.x - card.width / 2, top: box.top - GAP - card.height },
    ];
    if (docked) return aboveOrBelow;
    return [
      { left: right(box) + GAP, top: at.y - card.height / 2 },
      { left: box.left - GAP - card.width, top: at.y - card.height / 2 },
      ...aboveOrBelow,
    ];
  });
  // The edges, for a control that leaves no room beside it.
  for (const top of [stage.top, bottom(stage)]) {
    for (const left of docked ? [center.left] : [stage.left, right(stage)]) spots.push({ left, top });
  }

  // Covering the control costs the most, then its window, then the way from the card to the control.
  const cost = (spot: { left: number; top: number }) => {
    const box = { ...spot, width: card.width, height: card.height };
    const from = middle(box);
    return (
      overlap(box, control) * 1000 + (around ? overlap(box, around) * 10 : 0) + Math.hypot(from.x - at.x, from.y - at.y)
    );
  };
  return spots.map(inStage).reduce((best, spot) => (cost(spot) < cost(best) ? spot : best));
}
