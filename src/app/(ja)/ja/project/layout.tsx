import { WorkChromeLayer } from "@/components/WorkChromeLayer";

export default function JapaneseWorkLayout({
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
