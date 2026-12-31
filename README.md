# PrintKori (My Smart Print)

## PrintKori SaaS — run locally (all phases)

QR-code multi-shop print system (flow inspired by market products like Mudron; all copy, branding and UI design are PrintKori's own — teal/mint theme, Hind Siliguri, phone-mock hero, dark-teal dashboard sidebar) on top of the original local desk. Brand: **PrintKori**.

Run four terminals (or double-click `run-local.bat`, which starts DB + backend + frontend):

```powershell
npm.cmd run db:local # local embedded PostgreSQL on localhost:5432 (backend/.pgdata/, no system install needed)
npm.cmd run server   # backend API http://localhost:8787 (backend/server.mjs, PostgreSQL via DATABASE_URL — see .env.example)
npm.cmd run dev      # frontend http://localhost:5173 (Vite proxies /api -> 8787)
npm.cmd run agent    # Windows print agent (CLI) — add --code <pairing-code> [--dry-run] (agent/printkori-agent.mjs)
# …or the desktop agent window (pairing screen + live device/printer status + per-job QR):
#   cd agent-desktop && npm install && npm start
# Build the downloadable app (PrintKori-Agent.exe, unsigned portable):
#   cd agent-desktop && npm run build:win
# Dashboard → Devices → "এজেন্ট ডাউনলোড" serves that exe from agent-desktop/dist/
# (or drop a built exe into agent-download/ on the server). Windows may show a
# SmartScreen warning for the unsigned download — choose "More info → Run anyway".
```

Flow:

1. `/` — PrintKori landing (Mudron-style UI). `/login` — shop account (email/password locally; Google OAuth activates when `GOOGLE_CLIENT_ID` is set). New shop gets a 14-day trial and a slug like `/s/rahim-print-house`.
2. `/dashboard` — Mudron-style sidebar admin panel: সারসংক্ষেপ (today stats + recent orders + setup checklist), প্রিন্ট অর্ডার (pending/done/cancelled tabs, search, bulk select + Print, auto-print toggle, counter order), ডিভাইস (agent download + pairing code + printer on/off), QR ও লিংক (printable poster), বিল ও পেমেন্ট (subscription plans via bKash Send Money + TranxID claim, ৳300/device/month with 3/6/12-month discounts), রেফার করুন (`/r/:code` link, ৳300 bonus per referred shop subscription), সেটিংস (shop info / print prices / payment mode sub-tabs).
3. `/s/:shopSlug` — customer QR page with three order types: **Document** (PDF, B&W/colour, A4/A3, copies, page range, duplex), **Photo print** (JPG/PNG/WebP converted client-side to an exact-size PDF page; 4R/5R/6R/8R/A4/A3 at per-print shop rates), and **Certificate** (customer fills the design — theme, organisation, recipient, date, signatory, paper/orientation — sees a live preview, and the exact-size rendered PDF is uploaded; priced at document rate × copies). Price is calculated from the shop's rates server-side.
4. Payment rules:
   - **Cash** → `CASH_PENDING`; dashboard approve → `QUEUED`.
   - **bKash number mode** (no merchant needed) → customer enters TranxID; if the shop enabled *auto-print for number payments* the order goes straight to `QUEUED`, otherwise it waits as `PAYMENT_CLAIMED` for admin verification.
   - **bKash PG mode** (merchant checkout) → `PAYMENT_PENDING` until the checkout callback succeeds → `QUEUED` automatically. Locally (no `BKASH_BASE_URL` env) the callback is demo-verified from the tracking page.
5. `/track/:token` — customer live status incl. queue position. One job prints at a time per printer; later orders wait in FIFO queue.
6. Agent pairs with a 15-minute code, heartbeats printer list/status, prints queued PDFs serially via `pdf-to-printer` (reuse of `server/printBridge.js` spool logic), acks `PRINTED`/`FAILED`. Files are deleted after printing and never kept beyond 24h.
7. Original single-user desk (documents/photos/certificates/editors, IndexedDB) is unchanged at `/desk` and the tool routes.

Production (later, on your domain/hosting): install real PostgreSQL on the server, create a database/user, set `DATABASE_URL` in `.env`, then `npm.cmd run prod` builds `dist/` and the backend serves it on port 8787 with the API — put it behind your domain/reverse proxy and SSL. For exact Word→PDF conversion (iLovePDF-style, no formatting loss) also install LibreOffice on the server (`apt install libreoffice-writer`); the backend uses it automatically when present (`SOFFICE_PATH` overrides the binary), and falls back to in-browser conversion otherwise. Swap local uploads for S3/R2 when you scale; the API shape stays the same.

Local runtime data is git-ignored and never committed: local PostgreSQL data in `backend/.pgdata/` (dev only) and uploaded order files in `backend/uploads/`. A fresh clone starts with an empty database; register a shop at `/login` to begin.

---

## Original My Smart Print desk notes

A private, single-user print desk for one person and one browser. Upload almost any document format — PDF, Word, Excel, PowerPoint, OpenDocument, RTF, HTML, Markdown, CSV, plain text, code and images — with automatic conversion into print-ready pages, edit the text in a word-processor-style Document Editor, lay out press-ready passport/stamp/photo sheets, combine several people on one sheet, design certificates, edit photos, documents and certificates in a full visual editor, see the exact cost in Bangladeshi Taka (৳), print to a printer installed on the computer or from a phone on the same Wi-Fi, and keep every order organised.

Everything stays on this device in IndexedDB (`my-smart-print-db`). There is no account, payment, cloud upload or external QR service. A small local bridge lets the computer list its installed printers and send print jobs over the local connection.

## Run it

```powershell
npm install
npm run dev
```

Open the printed local address (normally `http://localhost:5173`). The dev and preview servers listen on the local network automatically (`host: true`), so the same address also serves phones on the same Wi-Fi.

```powershell
npm run build     # production build in dist/
npm run preview   # preview the production build (port 4173)
```

### Local printer bridge

The Vite dev/preview server includes a local bridge (no separate process needed) with these endpoints:

- `GET /__print-bridge/printers` — lists printers installed on this computer by name, with driver, paper sizes, default/offline/virtual flags and status.
- `GET /__print-bridge/lan-urls` — returns the computer's Wi-Fi addresses for the phone QR/link.
- `POST /__print-bridge/print` — accepts a PDF blob and printer options and sends it to the selected installed printer using `pdf-to-printer`.

Open the home page on the computer. The **Local printer** card shows the bridge status, lets you pick a printer, refresh the list and send a one-page **Print test page**. Keep the site running on the computer while printing. If no printer appears, install it in Windows Settings → Bluetooth & devices → Printers & scanners, then press **Refresh**.

> Printing requires the site to be served by `npm run dev` or `npm run preview` on the computer (not only a static `dist/` file opened elsewhere), because the bridge runs in that local server. The normal browser print dialog is always available as a fallback.

### Print from a phone

A phone cannot open `localhost` on the computer. On the home page, the QR code automatically switches to the computer's Wi-Fi address (for example `http://192.168.1.152:5173/`) when the bridge reports one. Scan it with the phone camera, or open the **Phone link** shown in the Local printer card.

1. Keep the site open and the computer awake on the same Wi-Fi as the phone.
2. Open an order, photo sheet, group sheet or certificate on the phone and press **Print**.
3. On the print sheet, choose the printer installed on the computer by name. The computer does the printing; the phone only sends the job.
4. If the printer is virtual/PDF, a save window opens on the computer, not on the phone.

The header QR button works on every page. You can also edit the link, copy it, download the QR as PNG or open the normal browser print dialog.

## Default admin PIN

- **Default PIN: `2580`**
- Open **Admin** in the header, enter the PIN, then go to **Backup & security → Update PIN** to change it.
- The console unlocks for that browser tab only. Use **Lock console** when done.
- The default PIN is not meant to protect sensitive data on a shared computer until you change it.

## What is included

### Language

- Switch between **English** and **বাংলা** from the header (or the print sheet) with the language button; the choice is saved in `localStorage` (`msp_language`).
- Bangla mode translates navigation, buttons, labels, validation messages, toasts, dynamic counts and page title. Brand names, commands and URLs stay unchanged.

### Documents — `/documents`
- **Drop your documents here accepts every common format** (up to 50 MB each, multiple files welcome):
  - **PDF** — kept as-is; page count is detected.
  - **Images** — JPG, JPEG, JFIF, PNG native; WebP, GIF, BMP, SVG, AVIF and ICO are normalised to PNG automatically.
  - **Word** — `.docx` converted with Mammoth (headings, bold/italic, lists, tables, embedded images); legacy `.doc` uses a best-effort browser text extractor.
  - **Spreadsheets** — `.xlsx`, `.xls`, `.xlsm`, `.xlsb`, `.ods`, `.csv`, `.tsv` rendered as readable paginated tables (wide sheets switch to landscape; rows repeat the header and flow onto extra pages).
  - **Presentations** — `.pptx` and `.odp` slides rendered as landscape slide pages; legacy `.ppt` uses a best-effort text extractor.
  - **Text documents** — `.odt`, `.rtf`, `.html`, `.htm`, Markdown (`.md`), `.txt`, JSON, XML, YAML, logs, config and source-code files.
- Conversion runs **entirely in this browser** and produces a real multi-page A4 PDF (rasterised from the browser's own text layout so Bangla and other scripts print correctly) while preserving the original filename. No originals are overwritten; the stored record keeps `convertedFrom`, original size and editable HTML.
- Converted text documents get an **Editable text** badge and an **Edit document text** action on their card and in the preview; the original source file is never modified.
- Thumbnail library, PDF/image preview, page count detection, document search, download (converted files download as `.pdf`).
- Paper catalogue: A4, A3, A5, A6, B4, B5, Letter, Legal, Executive, Tabloid, Statement, Folio, 4R, 5R, 6R, 8R and 16K. A3 uses its own rates; other sizes are billed at A4 rates.
- Options: Black & White or Colour, Single-sided or Double-sided, copies, all pages or a custom page range such as `1-3, 5, 8-10`.
- Live cost breakdown, duplex saving, **Print now** (saves the order and opens the print sheet/bridge flow), **Save order**.
- **Print options** / **Print again** restores the saved settings; **Print now** in order details prints the saved order without opening the studio.

### Document editor — `/document-editor`
- A dedicated word-processor-style text editor for uploaded Word, Excel, PowerPoint, OpenDocument, RTF, HTML, Markdown, CSV, text and code documents, plus blank A4 letters, applications, CVs and notices.
- Rich-text toolbar: undo/redo, paragraph/heading/quote/code style, font family and size, bold/italic/underline/strikethrough, bulleted and numbered lists, left/center/right/justify alignment, text colour, highlight colour, clear formatting.
- Insert tools: 3 × 3 table, image (embedded locally), signature block, horizontal line and page break. A4 **Portrait** or **Landscape** can be switched at any time.
- Scaled WYSIWYG A4 sheet with live word count, unsaved-change indicator, page count display and browser-leave warning.
- **Save as new PDF** creates a brand-new library document with editable HTML attached; **Download PDF** exports a `.pdf`; **Print** opens the normal print sheet. The source document is never overwritten.
- Entry points: **Edit document text** from a converted document card or preview, upload from the Document Editor start screen, pick an editable library document, start blank A4, or upload Office/text files from the Visual Editor start screen (they are handed over here automatically). PDFs and images open in the visual editor instead.
- Draft hand-off is stored in IndexedDB setting `documentEditorDraft`; the visual editor continues to use `editorDraft`.

### Photo studio — `/photos`
- Upload JPG/JPEG/PNG photos (up to 50 MB) into a private local photo library, select or delete them.
- Built-in products: **Passport** (35 × 45 mm, 8 copies on 4R), **Stamp** (20 × 25 mm, 20 copies on 4R), **4R, 5R, 6R, 8R, A4 and A3** photo prints.
- **Custom width × height in millimetres** with a chosen photo sheet (4R, 5R, 6R, 8R, A4, A3). The best portrait/landscape grid is calculated automatically; up to 100 photos per sheet. A size that cannot fit shows a clear validation message.
- **Auto face framing** using bundled MediaPipe BlazeFace (`public/blaze_face_short_range.tflite`, local WASM under `public/mediapipe/wasm/`); falls back safely when no face is found.
- **Picture editing**: zoom, left/right and up/down position, rotate 90°, flip horizontal/vertical, brightness, contrast, saturation, **Auto enhance** (analyses the photo and balances tone), and 10 one-tap looks — Original, Vivid, Soft, Warm, Cool, Bright, Dramatic, Fade, Sepia and Mono. Edits are baked into a high-resolution canvas copy (max 6000 px / 24 MP) for print; the original photo is never modified.
- **Manual quantities**: choose total pieces and how many photos go on each sheet, including partial last sheets (for example 10 photos with 8 per sheet → 2 sheets, the last one partially filled).
- Colour or Black & White, cutting guides, live press-sheet preview, live cost, **Print now**, **Save order**.
- Saving is prevented from deleting a photo that still has a pending/printing photo order. Completed/cancelled orders remain in history; if the source photo was deleted they show a clear “source removed” note and cannot be reprinted.

### Group photo sheet — `/photos/mix`
- Put **2, 3 or more people's different photos on one sheet**, one copy each or custom copies per person, so you can cut and use them individually.
- Each person/photo slot has its own library/upload photo, **copies per sheet**, auto face framing, zoom, position, rotation, flip, brightness/contrast/saturation, auto enhance and one-tap looks.
- Slots fill the sheet grid in order; every sheet repeats the same mixed layout. Built-in and custom mm sizes use the same grid rules as the single-photo studio.
- Pricing is sheet rate × sheet count. Mixed orders save `options.mixItems` (per-person photo, count and edits), `options.photoIds`, and can be reopened/reprinted from **Orders** back into `/photos/mix?order=...`.
- All source photos for pending/printing orders are protected from deletion.

### Certificates — `/certificates`
- Four themes: Royal Navy & Gold, Burgundy & Copper, Emerald & Gold, Modern Sky Blue.
- Editable text: organisation, title, presented line, recipient, award description, date, certificate number, signatory name and signatory title. Organisation, title and recipient are required and validated.
- A4 or A3, Landscape or Portrait, Colour or Black & White, copies (1–999).
- Dedicated live certificate preview, live cost, **Print now**, **Save order**.
- A complete certificate design snapshot is stored in each order, so a saved certificate can be printed or opened again with **Print again** without any original file.

### Visual editor — `/editor`
- Open any **photo, image document, PDF page** (rasterised locally per page) or a **certificate design snapshot** in a Photoshop-style canvas editor; originals are never overwritten.
- The start-screen file picker accepts all formats: Office/text files are converted and handed to the **Document Editor** automatically; PDFs and images (including WebP/GIF/BMP/SVG/AVIF/ICO normalised to PNG) open on the canvas.
- Tools: Pan, Select, Crop, Brush, Eraser, Marker/Highlighter, Clone, Blur, Eyedropper/Pick, Fill, Gradient, Line, Arrow, Rectangle, Ellipse, Triangle, Diamond, Star and Text.
- Quick document tools: **Whiteout**, **Redact**, **Marker**, **Signature**, **Add text** and **Crop**; text presets for headings, body, signatures and stamps.
- Adjustments: 10 looks plus brightness, contrast, saturation, blur, grayscale, sepia, invert, hue, **Auto enhance**, reset and **Apply to image**.
- Canvas operations: rotate 90°, flip horizontal/vertical, resize (with optional aspect lock), fit onto A4/A5/certificate/square page presets, fill white and clear transparent.
- Undo/redo history, zoom/fit, touch and mouse drawing, selection fill/erase/crop, and non-destructive live previews until applied.
- Export as **PNG, JPG or PDF**; download, save as a new document or photo in the library, print from the browser, or send directly to the selected PC printer through the local bridge.
- Entry points: **Edit in visual editor** from the photo studio, document library, document preview (per PDF page) and certificate studio; or start from `/editor` with a file, library item or blank page.

### Orders — `/orders`

All document, photo, group-photo and certificate jobs are saved together (status chips, search, cards, order details, timeline, cost breakdown, reprint/print actions, delete/cancel). Every saved order locks in its own prices and currency from when it was created. Reprinting a photo/group/certificate restores the design settings; reprinting a document restores print options when its source file is still in the library.

### QR code
- QR icon in the header opens **Scan to open this page** for the current page (including `/photos`, `/photos/mix`, `/certificates`, etc.).
- Home page has a dark QR card with **Show QR & copy link**; on localhost it prefers the computer's LAN URL so phones can open it.
- The QR image is generated fully in the browser as a PNG. Edit the link, reset to the current page, copy it, download `my-smart-print-qr.png`, or test the link.

## Default prices (BDT ৳)

Rates are stored in the browser and can be edited in **Admin → Pricing**; newly saved prices apply to new orders only.

| Item | Default |
| --- | ---: |
| A4 · Black & White per printed side | ৳2 |
| A4 · Colour per printed side | ৳10 |
| A3 · Black & White per printed side | ৳5 |
| A3 · Colour per printed side | ৳20 |
| Double-sided saving | 5% |
| Passport sheet (35 × 45 mm, 8 copies on 4R) | ৳60 / sheet |
| Stamp sheet (20 × 25 mm, 20 copies on 4R) | ৳50 / sheet |
| 4R print (4 × 6 in) | ৳15 |
| 5R print (5 × 7 in) | ৳25 |
| 6R print (6 × 8 in) | ৳35 |
| 8R print (8 × 10 in) | ৳60 |
| A4 photo print | ৳40 |
| A3 photo print | ৳80 |

- Certificate pricing uses the standard document rate: 1 page per certificate, single-sided (A4/A3 × B&W/Colour) × copies.
- Photo sheets/prints are single-sided. Non-A3 document sizes use A4 rates.
- Money uses Taka formatting with lakh/crore grouping, e.g. `৳1,25,456.50`.
- Older data saved with Indian rupees (`₹`) and no photo rates is automatically migrated to `৳` plus the default photo rates while keeping custom document rates. Old saved orders keep their original currency/cost snapshot.

## Printing

**Print now** saves the order and opens the print sheet. From there you can either:

1. Choose a printer installed on the computer and send the PDF directly through the local bridge (recommended for phones and one-click PC printing), or
2. Open the browser print dialog / **Browser print** as a fallback.

The print-only pages are built at the exact paper/photo dimensions with zero margins. PDF pages are rasterised locally at about 150 dpi; images and baked photo edits are sent at high quality.

In a browser print dialog check:

1. **Destination**: choose your printer (or “Save as PDF”).
2. **Paper size**: match the job — A4, A3, or the photo paper (e.g. 4R / 6 × 4 in for passport/stamp/4R prints).
3. **Margins**: None.
4. **Scale**: 100% / Default (do not use “Fit to page” for exact certificate/photo sizes).
5. **Background graphics**: ON for certificates, cutting guides and colour backgrounds.
6. **Double-sided / duplex**: browser pages cannot force this; for document orders marked Double-sided choose two-sided printing in the dialog. Photo and certificate orders are single-sided.

Actual physical size depends on the printer driver honouring the requested paper size and 100% scale.

## Backup & security

- **Admin → Backup & security → Download backup** creates an encrypted `.mspbackup` file with a password you choose (minimum 6 characters). Encryption is AES-256-GCM with a PBKDF2-SHA256 key (210,000 iterations). It includes documents, photos, orders and prices.
- **Restore backup** validates and decrypts the file in the browser. Restoring **replaces all** current documents, photos, orders and prices on this device, so download a fresh backup first if needed. Backups made before photo support existed are still accepted (they restore with an empty photo library).
- The **Update PIN** form changes the admin PIN (4–8 digits). Current PIN is required.
- Clearing browser site data, using private browsing, or changing browser profiles removes the local library. Keep an encrypted backup somewhere safe.

## Tech stack

- Vite 6, React 18, React Router 6, Tailwind CSS v4, lucide-react
- `pdfjs-dist` for local PDF page counts/rendering, `jspdf` for local print PDFs
- `mammoth` for DOCX → HTML, `xlsx` (SheetJS) for spreadsheets/CSV/TSV, `jszip` for PPTX/ODT/ODS/ODP XML parsing, `cfb` for legacy `.doc` compound-file text extraction, `html-to-image` for rasterising formatted pages before PDF assembly
- `pdf-to-printer` for the computer printer bridge
- `@mediapipe/tasks-vision` + bundled BlazeFace model for local face detection
- `qrcode` for local offline QR generation
- `@noble/ciphers` + `@noble/hashes` for encrypted backups
- IndexedDB stores: `documents`, `photos`, `orders`, `settings` (database `my-smart-print-db`, version 2)
- All-format conversion is client-side and uses the browser's own text shaping/rendering, so Bangla, English and mixed-script documents print with correct glyphs. No file leaves the device.

## Project map

```text
server/
  printBridge.js              local printer list / LAN URLs / PDF print bridge + Vite plugin
src/
  App.jsx                     routes: /, /documents, /document-editor, /photos, /photos/mix, /editor, /certificates, /orders, /admin, /print-sheet
  context/AppContext.jsx      local DB state, all-format upload conversion, save-from-editor, orders, pricing, restore
  context/PrintContext.jsx    print-only portal + print job runner
  lib/documentConverter.js    universal upload intake: PDF/image check, DOCX/XLSX/PPTX/ODF/RTF/HTML/Markdown/CSV/text → editable HTML → paginated A4 PDF
  lib/editorSession.js        IndexedDB hand-off for opening files/photos/certificates in the visual editor and text documents in the Document Editor
  lib/print.js                pricing defaults, paper catalogue, photo products, custom grids, costs
  lib/printJobs.jsx           document, photo, group-photo and certificate print job builders
  lib/photoEditor.js          auto enhance, filters, geometry and high-resolution baked edits
  lib/visualEditor.js         canvas drawing, shapes, transforms, adjustments, presets and export helpers
  lib/documentEditorDictionary.js  English→Bangla strings and patterns for all-format uploads and the Document Editor
  lib/editorDictionary.js     English→Bangla strings and patterns for the visual editor
  lib/faceFrame.js            BlazeFace auto framing with safe fallback
  lib/mixPhoto.js             group-sheet slot normalization, fitting and mixed-order helpers
  lib/printBridge.js          browser client for the local printer bridge
  lib/printPdf.js             local print sheet to PDF builder
  lib/i18n.jsx, bnDictionary.js  English/Bangla language provider and dictionary
  lib/certificates.js         themes and A4/A3 page specs
  lib/backup.js, db.js        encrypted backup + IndexedDB helpers
  components/UploadZone.jsx, DocumentLibrary.jsx, PreviewModal.jsx  all-format upload dropzone, library cards and preview/edit actions
  components/PhotoSheet.jsx   millimetre-accurate single and mixed press photo sheet
  components/LocalPrinterCard.jsx  home-page local printer status and test print
  components/CertificateArtwork.jsx  scalable certificate design
  components/editor/EditorStartScreen.jsx  visual editor start screen (file, library, blank presets)
  components/QrShareModal.jsx, QrCodeImage.jsx, lib/useQrCode.js
  pages/                      Home, Documents, Document Editor, Photo studio, Group photo sheet, Visual editor, Certificates, Orders, Admin, Print sheet
  index.css                   app styles + A4 export/document-editor sheet, table, slide and print-ready content styles
```
