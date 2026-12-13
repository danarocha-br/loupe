// The liquid the checkbox and the switch move as, the collapsed pill's way: shapes blurred, then
// cut back to a sharp edge, so two that come within about 2px run together through a neck. The
// shapes themselves are laid over the result, so only what joins them is liquid. In the units of
// the `svg` it is in, which the region is given in: room for the shapes and their blur.

export function GooFilter({ id, x, y, width, height }: { id: string; x: number; y: number; width: number; height: number }) {
  return (
    <defs>
      <filter id={id} x={x} y={y} width={width} height={height} filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
        <feGaussianBlur in="SourceGraphic" stdDeviation="1.4" result="blur" />
        <feColorMatrix in="blur" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 18 -8.5" result="goo" />
        <feMerge>
          <feMergeNode in="goo" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
    </defs>
  );
}
