import type { Metadata, Viewport } from "next";
import "katex/dist/katex.min.css";
import "./globals.css";
import { ThemeProvider } from "@/components/theme/ThemeProvider";
import { AudioSettingsProvider } from "@/components/theme/AudioSettingsProvider";
import { AmbientBackdrop } from "@/components/theme/AmbientBackdrop";

export const metadata: Metadata = {
  title: "WITTOPIA — Trắc Nghiệm & Quản Lý Điểm",
  description: "WITTOPIA Live Assessment & Grading Studio",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

const THEME_INIT_SCRIPT = `(function(){try{var raw=localStorage.getItem('wittopia_ui_prefs_v1');var p=raw?JSON.parse(raw):{};var r=document.documentElement;r.dataset.theme=p.theme==='classic'?'classic':p.theme==='christmas'?'christmas':'liquid';r.dataset.mode=p.mode==='dark'?'dark':'light';r.dataset.lite=p.lite?'true':'false';}catch(e){var r=document.documentElement;r.dataset.theme='liquid';r.dataset.mode='light';r.dataset.lite='false';}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="vi"
      data-theme="liquid"
      data-mode="light"
      data-lite="false"
      suppressHydrationWarning
    >
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700&family=Oswald:wght@500;600;700&display=swap"
          rel="stylesheet"
        />
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="font-sans antialiased selection:bg-[#043F41] selection:text-[#EDF4F3] overflow-x-hidden">
        <ThemeProvider>
          <AudioSettingsProvider>
            <AmbientBackdrop />
            {children}
          </AudioSettingsProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
