import type { Metadata } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import { Suspense } from "react";
import { Nav, NavFallback } from "@/components/nav";
import { Providers } from "@/trpc/client";
import "./globals.css";


export const metadata: Metadata = {
  title: "WeightGuessr",
  description: "Look at an object, guess its weight. Five rounds, lowest score wins.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <Providers>
          <Suspense fallback={<NavFallback />}>
            <Nav />
          </Suspense>
          <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8">{children}</main>
          <footer className="py-6 text-center text-xs text-stone-500">
            WeightGuessr · Team Bughouse · COMP 426
          </footer>
        </Providers>
      </body>
    </html>
  );
}
