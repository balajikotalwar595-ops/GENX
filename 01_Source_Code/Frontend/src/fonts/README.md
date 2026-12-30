# Local Fonts (`src/fonts/`)

This folder is reserved for self-hosted font files (for example `.woff2` files) that will be loaded with [`next/font/local`](https://nextjs.org/docs/app/getting-started/fonts#local-fonts) once the project's final typography assets are approved.

No external fonts are downloaded or bundled right now. The application currently relies on crisp system UI fonts with Devanagari fallbacks for Hindi (`hi`) and Marathi (`mr`).

## Recommended files when adding local fonts

- **Latin / UI text:** e.g. `Inter-Regular.woff2`, `Inter-Medium.woff2`, `Inter-SemiBold.woff2`, `Inter-Bold.woff2` (or a single variable font `Inter-Variable.woff2`)
- **Devanagari (Hindi & Marathi):** e.g. `NotoSansDevanagari-Regular.woff2`, `NotoSansDevanagari-Medium.woff2`, `NotoSansDevanagari-SemiBold.woff2`, `NotoSansDevanagari-Bold.woff2`

Keep licensing notices (such as `OFL.txt`) alongside any font files you commit.

## How to wire them with `next/font/local`

1. Place the `.woff2` files directly inside `src/fonts/`.
2. Load them in `src/app/layout.tsx`:

   ```tsx
   import localFont from "next/font/local";

   const inter = localFont({
     src: [
       { path: "../fonts/Inter-Regular.woff2", weight: "400", style: "normal" },
       { path: "../fonts/Inter-Medium.woff2", weight: "500", style: "normal" },
       { path: "../fonts/Inter-SemiBold.woff2", weight: "600", style: "normal" },
       { path: "../fonts/Inter-Bold.woff2", weight: "700", style: "normal" },
     ],
     variable: "--font-inter",
     display: "swap",
   });

   const devanagari = localFont({
     src: [
       { path: "../fonts/NotoSansDevanagari-Regular.woff2", weight: "400", style: "normal" },
       { path: "../fonts/NotoSansDevanagari-Medium.woff2", weight: "500", style: "normal" },
       { path: "../fonts/NotoSansDevanagari-SemiBold.woff2", weight: "600", style: "normal" },
       { path: "../fonts/NotoSansDevanagari-Bold.woff2", weight: "700", style: "normal" },
     ],
     variable: "--font-devanagari",
     display: "swap",
   });
   ```

3. Apply `${inter.variable} ${devanagari.variable}` to `<html lang="en" ...>` in `src/app/layout.tsx`.
4. Reference the CSS variables in `src/app/globals.css`:

   ```css
   @theme {
     --font-sans: var(--font-inter), var(--font-devanagari), "Segoe UI", ui-sans-serif, system-ui, sans-serif;
   }
   ```

5. Run `npm run typecheck` and `npm run build` to verify both Latin and Devanagari scripts bundle cleanly offline and on Vercel.
