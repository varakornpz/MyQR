# Changelog

## 1.0

- Separate Create QR (`/create`) and My QR codes (`/`) through the sidebar only.
- Mobile layouts with QR cards, readable inputs and larger touch targets.
- Accurate Active, Paused, Expired, Pending, Processing and Failed labels, with automatic library refresh while files process.
- Signature-verified MOV uploads (`video/quicktime`) and a playback fallback for unsupported browsers/codecs. No video transcoding.
- Copy QR image as PNG after creation and on the detail page; Copy link remains separate.
- QR-logo browser favicon and Apple touch icon, served under the public namespace.
- Version 1.0 and image build date/time displayed in Bangkok time. GitHub supplies the UTC build timestamp to Docker; restarts preserve it.

Validation: 38 unit tests, TypeScript, production Docker build, real local PNG/WebM/MOV upload-transfer-range-expiry checks and mobile/desktop browser layout checks. Live R2 is not used by the local media tests. Clipboard API tests verify PNG payloads and fallback behavior; real clipboard completion remains dependent on browser permissions. Codec playback on every browser/device is not guaranteed.
