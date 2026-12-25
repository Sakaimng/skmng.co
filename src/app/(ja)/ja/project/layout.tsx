import { WorkChromeLayer } from "@/components/WorkChromeLayer";

export default function JapaneseProjectLayout({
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
