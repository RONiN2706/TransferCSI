export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui", maxWidth: 560, margin: "40px auto", padding: "0 16px", colorScheme: "light dark" }}>{children}</body>
    </html>
  );
}
