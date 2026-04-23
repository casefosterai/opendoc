import type { Metadata, Viewport } from "next";
import "./globals.css";
import CasefosterBadge from "@/components/CasefosterBadge";

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL || "https://opendoc.casefoster.ai"
  ),
  title: {
    default: "OpenDoc",
    template: "%s · OpenDoc",
  },
  description: "Look up any U.S. doctor's pharma payments.",
  applicationName: "OpenDoc",
  appleWebApp: {
    capable: true,
    title: "OpenDoc",
    statusBarStyle: "black-translucent",
  },
  openGraph: {
    type: "website",
    siteName: "OpenDoc",
    title: "OpenDoc",
    description: "Look up any U.S. doctor's pharma payments.",
  },
  icons: {
    icon: "/icon.svg",
    apple: "/apple-icon.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#0A0A0B",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        {children}
        <CasefosterBadge slug="opendoc" />
      </body>
    </html>
  );
}
