# Arcade – nasazení na Cloudflare Workers

Projekt se sestavuje pomocí Vite a statické soubory se nasazují přes konfiguraci `wrangler.jsonc`.

## Nastavení Cloudflare
- Repository root: `/`
- Build command: `npm run build:pages`
- Deploy command: `npx wrangler deploy`
- Výstupní složka: `dist/public` (nastavena ve `wrangler.jsonc`)
- `wrangler.jsonc` ponechte v kořenové složce projektu.

## Aktualizace existujícího webu
1. Rozbalte ZIP a nahrajte jeho obsah (nikoliv nadřazenou složku) do existujícího GitHub repozitáře.
2. Nahraďte stejnojmenné soubory a přidejte nové soubory.
3. Potvrďte změny tlačítkem **Commit changes**.
4. Cloudflare po novém commitu automaticky spustí sestavení a nasazení.
5. Po dokončení otevřete stávající adresu svého webu na `workers.dev`.

## Lokální spuštění
Vyžaduje Node.js 20.19+ nebo 22.12+: `npm install` a potom `npm run dev:client`.

## Poznámky
- Pro Cloudflare Workers používejte `npm run build:pages` a `npx wrangler deploy`.
- `npm run build` zůstává původním Replit/full-stack buildem.
- Herní postupy, nejlepší výsledky, garáž, odemčená auta a coiny se ukládají do `localStorage` konkrétního prohlížeče. Automaticky se nesynchronizují mezi zařízeními.
- Soubor `client/public/_redirects` záměrně není součástí projektu; dříve způsoboval konflikt s nastavením Cloudflare.
