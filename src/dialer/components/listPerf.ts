/** FlatList settings that keep long lists (thousands of calls/contacts) scrolling at 60 fps on mid-range phones. */
export const LIST_PERF = {
  initialNumToRender: 12,
  maxToRenderPerBatch: 10,
  updateCellsBatchingPeriod: 20,
  windowSize: 11,
  removeClippedSubviews: false, // detaching rows leaves blank gaps (and missing headers) with swipe rows
} as const;
