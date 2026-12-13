export interface ViewRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Whether the point (x, y) lies inside `view` (the camera's visible world rectangle), grown by `margin` px on every side. */
export function isInView(x: number, y: number, view: ViewRect, margin = 0): boolean {
  return x >= view.x - margin && x <= view.x + view.width + margin && y >= view.y - margin && y <= view.y + view.height + margin;
}
