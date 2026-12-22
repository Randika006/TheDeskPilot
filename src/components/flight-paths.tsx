// The background of the login and sign-up pages: customers' messages fly to the
// form with the pointer from our logo, and each one ends in a tick.
//
// It is only decoration, so screen readers skip it, and phones don't show it.
// Everything has landed after about 4 seconds: movement that lasts longer than
// 5 would need a pause button. The movement is in src/app/globals.css.

// Each route starts at a message and ends beside the form.
const LEFT = [
  { start: [60, 110], curve: "C170 50 270 150 420 195", end: [420, 195], delay: 0 },
  { start: [30, 300], curve: "C130 350 230 230 420 280", end: [420, 280], delay: 0.7 },
  { start: [100, 470], curve: "C190 500 280 420 420 365", end: [420, 365], delay: 1.4 },
];
const RIGHT = [
  { start: [380, 95], curve: "C290 60 170 130 20 195", end: [20, 195], delay: 0.35 },
  { start: [405, 270], curve: "C310 340 190 240 20 280", end: [20, 280], delay: 1.05 },
  { start: [340, 455], curve: "C260 510 160 410 20 365", end: [20, 365], delay: 1.75 },
];

export function FlightPaths() {
  const size = "absolute top-0 h-full w-[calc(50%-17rem)] max-w-xl";
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 hidden overflow-hidden lg:block">
      <Side routes={LEFT} className={`${size} right-[calc(50%+17rem)]`} align="xMaxYMid" />
      <Side routes={RIGHT} className={`${size} left-[calc(50%+17rem)]`} align="xMinYMid" />
    </div>
  );
}

function Side({ routes, className, align }: { routes: typeof LEFT; className: string; align: "xMaxYMid" | "xMinYMid" }) {
  return (
    <svg viewBox="0 0 440 560" preserveAspectRatio={`${align} meet`} className={className} fill="none" strokeLinecap="round" strokeLinejoin="round">
      {routes.map(({ start, curve, end, delay }) => {
        const path = `M${start[0]} ${start[1]}${curve}`;
        return (
          <g key={path}>
            <path d={path} strokeWidth="1.5" strokeDasharray="2 7" className="stroke-brand-line" />
            {/* The customer's message */}
            <g transform={`translate(${start[0] - 16} ${start[1] - 14})`} strokeWidth="1.5" className="fill-white stroke-brand-line">
              <path d="M4 0h24a4 4 0 0 1 4 4v14a4 4 0 0 1-4 4H14l-6 5v-5H4a4 4 0 0 1-4-4V4a4 4 0 0 1 4-4z" />
              <path d="M8 8h16M8 14h10" />
            </g>
            {/* The pointer, turned so that it flies with its tip in front */}
            <g className="flight" style={{ offsetPath: `path("${path}")`, animationDelay: `${delay}s` }}>
              <path transform="rotate(45) scale(1.4) translate(-16 -14)" d="M23.3 7.1 7.9 13.2l6.7 2.7 2.7 6.7z" className="fill-brand" />
            </g>
            {/* It has arrived */}
            <g className="flight-end" style={{ animationDelay: `${delay + 2}s` }}>
              <circle cx={end[0]} cy={end[1]} r="9" className="fill-brand" />
              <path d={`M${end[0] - 4} ${end[1]}l3 3 5-6`} strokeWidth="2" className="stroke-white" />
            </g>
          </g>
        );
      })}
    </svg>
  );
}
