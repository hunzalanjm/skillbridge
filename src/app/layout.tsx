import type { Metadata } from "next";
import type { ReactNode } from "react";
import { APP_CONFIG } from "@/config/app";
import "@/styles/globals.css";
import "@/styles/modules.css";

export const metadata: Metadata = {
  title: APP_CONFIG.name,
  description: APP_CONFIG.description,
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
