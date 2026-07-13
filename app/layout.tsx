import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "營養配方指南｜TFDA 特定疾病配方食品查詢與比較",
  description:
    "依疾病與照護需求篩選 TFDA 特定疾病配方食品，查看完整成分，並比較多項營養配方。",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
  openGraph: {
    title: "營養配方指南",
    description: "篩選、查看、比較 TFDA 特定疾病配方食品。",
    locale: "zh_TW",
    type: "website",
    images: [
      {
        url: "/og-nutrition-guide.png",
        width: 1728,
        height: 909,
        alt: "營養配方指南｜TFDA 特定疾病配方食品篩選、成分與比較",
      },
    ],
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-Hant-TW">
      <body>{children}</body>
    </html>
  );
}
