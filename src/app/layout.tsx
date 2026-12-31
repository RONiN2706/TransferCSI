import type { Metadata } from "next";
// @ts-expect-error Next.js provides CSS side-effect import handling.
import "./globals.css";
export const metadata: Metadata = { title: "TransferCSI", description: "Transfer files securely with TransferCSI" };

const theme = `try{document.documentElement.dataset.theme=localStorage.theme||(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light")}catch(e){}`;

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: theme }} />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=IBM+Plex+Mono&display=swap" />
      </head>
      <body>{children}</body>
    </html>
  );
}
