import { WorkChromeLayer } from "@/components/WorkChromeLayer";

export default function JapaneseSeriesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <WorkChromeLayer />
      {children}
    </>
  );
}
