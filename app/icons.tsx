const paths = {
  grid: "M3 3h18v18H3zM3 9h18M3 15h18M9 3v18M15 3v18",
  pencil: "m4 16 12-12 4 4L8 20H4zM14 6l4 4",
  eraser: "m3 13 9-9 8 8-8 8H9zM8 8l8 8M11 20h10",
  fill: "m4 12 8-8 8 8-8 8zM11 3l4 4M4 12h16m1 4 2 3-2 2-2-2z",
  dropper: "m4 16 9-9 4 4-9 9H4zM11 6l7 7m-4-6 4-4 3 3-4 4",
  flipHorizontal: "M12 3v18m-3-5H3l6-8zm6 0h6l-6-8z",
  flipVertical: "M3 12h18m-5-3V3l-8 6zm0 6v6l-8-6z",
  rotateLeft: "M4 10h5m-5 0V5m0 5 4-4a7 7 0 1 1-1 12",
  rotateRight: "M20 10h-5m5 0V5m0 5-4-4a7 7 0 1 0 1 12",
  rotateHalf: "M20 7v5h-5m5 0a8 8 0 0 0-14-5M4 17v-5h5m-5 0a8 8 0 0 0 14 5",
  save: "M4 4h13l3 3v13H4zM8 4v6h8V4M8 20v-6h8v6",
  export: "M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5",
  people: "M3 21v-3l4-3h6l4 3v3M8 5h4l2 2v4l-2 2H8l-2-2V7zM18 5l3 2v4l-3 2m1 3 3 2v3",
  worlds: "m12 3 9 5v8l-9 5-9-5V8zM3 8l9 5 9-5m-9 5v8",
  menu: "M3 6h18M3 12h18M3 18h18",
  x: "M4 4h4l12 16h-4zM20 4 4 20",
  telegram: "m3 11 18-7-4 16-6-5-3 3v-5zM8 13l10-6",
  mail: "M3 5h18v14H3zM3 6l9 7 9-7",
} as const;

export type IconName = keyof typeof paths;

export function Icon({ name }: { name: IconName }) {
  return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.6" strokeLinecap="square" strokeLinejoin="miter">
    <path d={paths[name]} />
  </svg>;
}
