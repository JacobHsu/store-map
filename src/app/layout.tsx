import type { Metadata, Viewport } from "next";

const description = "在地圖上找到附近的好店，點一下就能看到地址和導航。";

export const metadata: Metadata = {
  title: "店家地圖",
  description,
  formatDetection: { telephone: false },
  openGraph: {
    siteName: "店家地圖",
    title: "店家地圖｜找到你附近的好店",
    description,
    type: "website",
    locale: "zh_TW",
  },
  twitter: { card: "summary" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  userScalable: false,
  themeColor: "#f6efe6",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-Hant">
      <body>{children}</body>
    </html>
  );
}
