/**
 * Fired by the top bar's "New analysis" button when the dashboard is already open, so the analyze box starts over
 * (empty, ready to type, in view) instead of the click doing nothing because the link points at the page we are on.
 */
export const NEW_ANALYSIS_EVENT = "flagbid:new-analysis";

export function requestNewAnalysis(): void {
  window.dispatchEvent(new Event(NEW_ANALYSIS_EVENT));
}
