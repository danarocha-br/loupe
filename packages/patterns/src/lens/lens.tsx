// LoupeLens: Loupe's lens, its brand mark, three filled arcs in `currentColor`. Filled, so
// outside the icon set's stroke rule, and a mark of Loupe's own, so the patterns', not
// `@loupe/ui`'s. Paper's bytes from the pill (Light 1a), moved onto a 24 × 22 box centred on
// the lens.
//
// Drawn by the collapsed pill (launcher/) and by the header's page tile (header/), each sizing
// and placing it from its own part's CSS. A module of its own, no pattern's: the header draws
// it without the launcher's code, and the launcher's entry, `@loupe/patterns/launcher`, loads
// it and nothing else besides itself. It imports nothing and has no stylesheet.

/** Loupe's lens, 24 × 22 unless its part's CSS sizes it. Always decoration: what it sits in is named. */
export const LoupeLens = () => (
  <svg data-lens="" width="24" height="22" viewBox="0 0 24 22" fill="currentColor" aria-hidden="true" focusable="false">
    <path d="M3.394 9.46C3.528 9.46 3.638 9.571 3.642 9.708 3.769 14.441 7.498 18.171 12 18.171 16.5 18.171 20.23 14.441 20.356 9.708 20.359 9.571 20.468 9.46 20.605 9.46 20.605 9.46 23.1 9.46 23.1 9.46 23.235 9.46 23.346 9.571 23.343 9.708 23.215 16.03 18.222 21.183 12 21.183 5.776 21.183 0.783 16.03 0.655 9.708 0.653 9.571 0.762 9.46 0.897 9.46 0.897 9.46 3.394 9.46 3.394 9.46Z" />
    <path d="M9.34 9.46C9.476 9.46 9.584 9.571 9.598 9.706 9.715 11.036 10.777 12.007 11.982 12.007 13.187 12.007 14.251 11.036 14.368 9.706 14.38 9.571 14.489 9.46 14.625 9.46 14.625 9.46 17.12 9.46 17.12 9.46 17.256 9.46 17.366 9.57 17.36 9.706 17.235 12.622 14.918 15.019 11.982 15.019 9.046 15.019 6.73 12.622 6.606 9.706 6.6 9.57 6.71 9.46 6.845 9.46 6.845 9.46 9.34 9.46 9.34 9.46Z" />
    <path d="M12 0.817C16.574 0.817 20.226 4.594 20.351 9.212 20.356 9.348 20.246 9.46 20.109 9.46 20.109 9.46 17.614 9.46 17.614 9.46 17.479 9.46 17.37 9.348 17.364 9.212 17.24 6.178 14.846 3.829 12 3.829 9.152 3.829 6.758 6.178 6.634 9.212 6.628 9.348 6.518 9.46 6.383 9.46 6.383 9.46 3.887 9.46 3.887 9.46 3.753 9.46 3.642 9.348 3.646 9.212 3.773 4.594 7.424 0.817 12 0.817Z" />
  </svg>
);
