import type { Metadata, Viewport } from "next";
import { Archivo, Archivo_Narrow, IBM_Plex_Mono } from "next/font/google";
import { SwRegister } from "@/components/SwRegister";
import "@/components/peta/peta.css";
import "@/components/peta-nyata/peta-nyata.css";
import "./globals.css";

const archivoNarrow = Archivo_Narrow({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-archivo-narrow",
  display: "swap",
});

const archivo = Archivo({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-archivo",
  display: "swap",
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-ibm-plex-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "JagaJalur — Papan Keputusan Gerbang Pendakian",
    template: "%s · JagaJalur",
  },
  description:
    "Alat operasional pengelola gerbang pendakian untuk memetakan rekomendasi PVMBG ke bagian jalur dalam km dan menerbitkan Kartu Rombongan yang tetap terbuka tanpa sinyal.",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: "/icon.svg",
    apple: "/icon.svg",
  },
};

export const viewport: Viewport = {
  themeColor: "#0F6B70",
  colorScheme: "light",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="id"
      data-scroll-behavior="smooth"
      className={`${archivoNarrow.variable} ${archivo.variable} ${ibmPlexMono.variable}`}
    >
      <body>
        <a className="skip-link no-print" href="#main-content">
          Lewati ke konten
        </a>
        <SwRegister />
        {children}
      </body>
    </html>
  );
}
