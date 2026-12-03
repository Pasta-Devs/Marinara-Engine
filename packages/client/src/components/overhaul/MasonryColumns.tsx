// Cards in side-by-side columns that grow on their own (Nov 25, her call): opening one card's model list pushes down
// only what is under it in that column, never the card beside it. A shared CSS grid row could not do that, since every
// card in a row starts below the tallest card of the row above.
//
// The column count follows the old grid rule (as many 26rem-wide columns as fit, and no more than the cards need), and
// cards go round-robin so the first cards still read across the top and a card never jumps to the other column when
// one beside it opens.
// Keyboard and reader order run down each column, which is the order the eye follows in a masonry layout.
import { Children, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "../../lib/utils";

// Panel 4 #3: 26rem, not 24, so the page centred at Home's width (78rem of content) gets two columns, as a 1440
// window does, rather than three narrower ones that truncate model names on ultrawide.
const MIN_COLUMN_REM = 26;
const GAP_REM = 0.75;

function columnsFor(width: number): number {
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const min = MIN_COLUMN_REM * rem;
  const gap = GAP_REM * rem;
  return Math.max(1, Math.floor((width + gap) / (min + gap)));
}

export function MasonryColumns({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [count, setCount] = useState(1);

  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    const measure = () => setCount(columnsFor(node.clientWidth));
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const items = Children.toArray(children);
  // Empty columns beside a few cards only make them narrower. A lone card keeps a second (empty) column where two
  // fit, so it stays card-sized instead of spanning the whole page.
  const columnCount = Math.min(count, Math.max(2, items.length));
  const columns: ReactNode[][] = Array.from({ length: columnCount }, () => []);
  items.forEach((item, index) => columns[index % columnCount]!.push(item));

  return (
    <div ref={ref} className={cn("ov-masonry", className)} data-columns={columnCount}>
      {columns.map((column, index) => (
        <div key={index} className="ov-masonry__column">
          {column}
        </div>
      ))}
    </div>
  );
}
