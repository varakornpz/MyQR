# Changelog

## 1.0.1

- Render Video.js controls with SVG icons, avoiding the embedded font blocked by the public CSP. Add playback speed choices.
- Navigate to the QR detail page after creation. Keep submit disabled during navigation and ignore duplicate submits.
- Keep R2 and SeaweedFS status visible after activation, including pending, completed and failed R2 cleanup. Retry failed cleanup without invalidating published media.
- Storage status is based on the transfer worker journal, not a live inventory of provider objects. Owner-only APIs return labels, not object keys or source credentials.

Validation: 47 unit tests, local browser video playback/control checks, double-click creation navigation, real local storage cleanup retry and production Docker build.

## 1.0

- Separate Create QR (`/create`) and My QR codes (`/`) through the sidebar only.
- Mobile layouts with QR cards, readable inputs and larger touch targets.
- Accurate Active, Paused, Expired, Pending, Processing and Failed labels, with automatic library refresh while files process.
- Signature-verified MOV uploads (`video/quicktime`) and a playback fallback for unsupported browsers/codecs. No video transcoding.
- Copy QR image as PNG after creation and on the detail page; Copy link remains separate.
- QR-logo browser favicon and Apple touch icon, served under the public namespace.
- Version 1.0 and image build date/time displayed in Bangkok time. GitHub supplies the UTC build timestamp to Docker; restarts preserve it.

Validation: 38 unit tests, TypeScript, production Docker build, real local PNG/WebM/MOV upload-transfer-range-expiry checks and mobile/desktop browser layout checks. Live R2 is not used by the local media tests. Clipboard API tests verify PNG payloads and fallback behavior; real clipboard completion remains dependent on browser permissions. Codec playback on every browser/device is not guaranteed.
