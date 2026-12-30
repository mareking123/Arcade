# Arcade – nasazení na Cloudflare Pages

## Nastavení projektu
- Framework preset: Vite (nebo None)
- Root directory: `/` (kořen repozitáře)
- Build command: `npm run build:pages`
- Build output directory: `dist/public`
- Node.js: 20 (nastavte proměnnou prostředí `NODE_VERSION` na `20`, pokud ji Cloudflare vyžaduje)

## Postup
1. Rozbalte ZIP.
2. Nahrajte obsah složky `Arcade` do nového GitHub repozitáře (bez složky `.git`, pokud je přítomná).
3. V Cloudflare otevřete Workers & Pages → Create application → Pages → Connect to Git.
4. Vyberte GitHub repozitář a nastavte výše uvedené hodnoty.
5. Klikněte na Save and Deploy.
6. Po úspěšném sestavení otevřete přidělenou adresu `*.pages.dev`.

## Lokální spuštění (volitelné)
Vyžaduje Node.js 20+: `npm install` a potom `npm run dev:client`.

## Poznámky
- `npm run build` zůstává původním Replit/full-stack buildem. Pro Cloudflare Pages používejte `npm run build:pages`.
- Stránka a hry fungují v prohlížeči. Skóre ukládané do `localStorage` zůstává v konkrétním prohlížeči/zařízení a automaticky se nesynchronizuje mezi zařízeními.
- Tato úprava nemění herní komponenty ani jejich vzhled.
