/**
 * Whether the widgets page is in edit mode. While it is, the home screen's
 * swipe gestures stand aside so widgets can be dragged.
 */
let editing = false;

export function setWidgetEditing(value: boolean) {
  editing = value;
}

export function isWidgetEditing() {
  return editing;
}
