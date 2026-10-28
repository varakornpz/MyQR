# UI direction

A compact content-management workspace. The QR preview is the main visual element.
Use concise English labels and one short description per section; no marketing copy.

- Ink `#172B4D`, primary `#3458D4`, background `#F5F7FB`, border `#E3E9F2`, success `#167354`.
- Locally bundled Noto Sans Thai Variable supports English UI and mixed-language QR titles.
- Desktop: navigation rail, summary row, two-column creation form/QR preview, paged list.
- Small screens: compact navigation, stacked form/preview, horizontally scrollable data table.
- Form labels, visible focus, reduced motion, explicit error/loading states, accessible icon controls.
- Heavy Video.js and QR-generation code load only on their relevant client surfaces.

Based on the existing UI/UX Pro Max and frontend-design skills; React guidance comes
from Vercel's React best practices and the version-matched Next.js bundled docs.
