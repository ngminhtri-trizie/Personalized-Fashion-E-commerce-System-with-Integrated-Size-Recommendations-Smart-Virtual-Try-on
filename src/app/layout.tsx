import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { CampaignCapture } from "@/features/marketing/campaign-capture";
import "@fontsource-variable/playfair-display";
import "@fontsource-variable/playfair-display/wght-italic.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Fashion Fit",
  description:
    "Khám phá sản phẩm thời trang và tìm size theo số đo của bạn.",
};

export default function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <html lang="vi">
      <body>
        <Suspense fallback={null}>
          <CampaignCapture />
        </Suspense>

        {children}
      </body>
    </html>
  );
}