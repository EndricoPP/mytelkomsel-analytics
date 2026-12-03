import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Breadcrumb, Nav } from "@/components/nav";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "MyTelkomsel Analytics",
  description: "Dashboard Data Analytics Life Cycle untuk ulasan MyTelkomsel di Google Play",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col gap-4 p-3 md:flex-row md:p-4">
        <aside className="min-w-0 rounded-xl border border-neutral-200 bg-white p-3 shadow-sm md:sticky md:top-4 md:h-[calc(100vh-2rem)] md:w-60 md:shrink-0">
          <p className="mb-3 border-b border-neutral-200 px-3 py-3 text-sm font-semibold">MyTelkomsel Analytics</p>
          <Nav />
        </aside>
        <div className="min-w-0 flex-1">
          <div className="px-2 pb-3 pt-2">
            <Breadcrumb />
          </div>
          <main className="space-y-4 px-2">{children}</main>
        </div>
      </body>
    </html>
  );
}
