import { CARD_BLEED_MM, type Card } from './card';

/** From past the edge to well inside the card. */
const [FROM, TO] = [-CARD_BLEED_MM, 10];

/** The edge of the card, and from each side a scale in mm. What it says at the edge of the real card is the error. */
export function CardTest({ card: { width, height, radius } }: { card: Card }) {
  const [x, y] = [CARD_BLEED_MM, CARD_BLEED_MM];
  const scales = [
    `translate(${x} ${y + height / 2})`,
    `translate(${x + width} ${y + height / 2}) rotate(180)`,
    `translate(${x + width / 2} ${y}) rotate(90)`,
    `translate(${x + width / 2} ${y + height}) rotate(270)`,
  ];
  return (
    <g stroke="#000" strokeWidth={0.1} fill="none">
      <rect x={x} y={y} width={width} height={height} rx={radius} />
      {scales.map((place) => (
        <g key={place} transform={place}>
          {Array.from({ length: TO - FROM + 1 }, (_, i) => FROM + i).map((mm) => {
            const arm = mm === 0 ? 5 : mm % 5 ? 1.5 : 3;
            return (
              <g key={mm}>
                <path d={`M${mm} ${-arm}V${arm}`} />
                {mm > 0 && mm % 5 === 0 && (
                  <text x={mm} y={-arm - 0.7} fontSize={2.4} textAnchor="middle" fill="#000" stroke="none">
                    {mm}
                  </text>
                )}
              </g>
            );
          })}
        </g>
      ))}
    </g>
  );
}
