/**
 * Nested `/ja` segment layout — metadata is owned by the Japanese root layout
 * and per-page exports. Kept as a pass-through for future ja-only chrome.
 */
export default function JapaneseSegmentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
