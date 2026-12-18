interface TraceLineProps {
  from: { x: number; y: number };
  to: { x: number; y: number };
}

/**
 * 고른 요소에서 코드 위치까지 잇는 선이에요. 근원의 점에서 시작해 머리카락 한 줄로 그려져요.
 * 화면 전체에 깔리지만 누르는 것은 받지 않아요.
 */
export default function TraceLine({ from, to }: TraceLineProps) {
  const bend = Math.max(48, Math.abs(to.x - from.x) * 0.45);
  const path = `M ${from.x} ${from.y} C ${from.x + bend} ${from.y}, ${to.x - bend} ${to.y}, ${to.x} ${to.y}`;

  return (
    <svg className="a-trace" aria-hidden="true">
      <path key={path} className="a-trace__line" d={path} pathLength={1} />
      <circle className="a-trace__origin" cx={from.x} cy={from.y} r={3.5} />
      <circle className="a-trace__end" cx={to.x} cy={to.y} r={2.5} />
    </svg>
  );
}
