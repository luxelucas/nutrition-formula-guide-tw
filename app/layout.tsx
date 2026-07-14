import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "營養配方指南｜TFDA 特定疾病配方食品查詢與比較",
  description:
    "依疾病與照護需求篩選 367 項 TFDA 特定疾病配方食品，瀏覽完整營養成分、適用對象、特色與熱量分布，並進行多產品比較。",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
  openGraph: {
    title: "營養配方指南",
    description: "篩選、查看成分並比較 367 項 TFDA 特定疾病配方食品。",
    locale: "zh_TW",
    type: "website",
    images: [
      {
        url: "/og.png",
        width: 1672,
        height: 941,
        alt: "營養配方指南：TFDA 特定疾病配方食品篩選、成分與比較",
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
