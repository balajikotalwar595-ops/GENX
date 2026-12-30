import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import ThemeProvider from "@/components/theme/ThemeProvider";
import LanguageProvider from "@/i18n/provider";
import { AuthProvider } from "@/components/auth/AuthProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "NEXTCIV – Community Impact Intelligence Platform",
    template: "%s | NEXTCIV",
  },
  description:
    "NEXTCIV is an incident-centric civic grievance intelligence platform connecting citizen reports, related complaints, coordinated resolution, and community verification.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7faf8" },
    { media: "(prefers-color-scheme: dark)", color: "#0b1712" },
  ],
};

// Runs synchronously before first paint to prevent a wrong-theme or wrong-language flash.
const INIT_SCRIPT = `(function(){try{var r=document.documentElement;var t=localStorage.getItem("nextciv-theme");var p=(t==="light"||t==="dark")?t:(window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light");r.classList.toggle("dark",p==="dark");r.setAttribute("data-theme",p);r.style.colorScheme=p;var l=localStorage.getItem("nextciv-locale");if(l==="hi"||l==="mr"){r.lang=l;r.setAttribute("data-locale",l);r.setAttribute("data-locale-pending","1");setTimeout(function(){r.removeAttribute("data-locale-pending")},1500);}else{r.lang="en";r.setAttribute("data-locale","en");}}catch(e){}})();`;

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen font-sans antialiased" suppressHydrationWarning>
        <ThemeProvider>
          <LanguageProvider>
            <AuthProvider>{children}</AuthProvider>
          </LanguageProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
