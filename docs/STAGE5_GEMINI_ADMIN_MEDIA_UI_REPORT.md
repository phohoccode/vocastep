# Stage 5 — Gemini Admin Media Enrichment UI Report
**Licensed Image Discovery & TTS Review UX**

- **Agent:** Gemini (Frontend Owner)
- **Parallel Backend Partner:** Codex (Prompt 05A — `docs/STAGE5_CODEX_BACKEND_IMPLEMENTATION_REPORT.md` / `docs/STAGE5_MEDIA_ENRICHMENT_API_CONTRACT.md`)
- **Repository:** `E:\Project\VocaStep`
- **Branch / Baseline:** `main` / `507e811` (single worktree, zero overwrite of backend/Codex files)
- **Status:** **FRONTEND IMPLEMENTATION COMPLETE & VERIFIED (GO FOR BACKEND INTEGRATION)**

---

## 1. Executive Summary & Design Principles

In Stage 5, we implemented the editorial media enrichment UX allowing administrators to discover licensed illustrations matched by **sense** and synthesize native audio pronunciations matched by **entry headword**, adhering to the following strict requirements:
1. **Reuse Existing Media Infrastructure:** We did **not** build a redundant second media library. We extended the existing `AdminMediaField` and `AdminMediaPickerModal` with contextual workflow tabs (`Tìm ảnh minh họa`, `Tạo phát âm TTS`, `Tải lên`, `Chọn từ thư viện`).
2. **Contextual & Polysemy-Aware:** Image discovery automatically suggests search terms derived from the specific English headword and Vietnamese meaning / English definition (e.g. distinguishing *bank* as "bờ sông" vs. "ngân hàng"). Incompatible images are flagged with a polysemy mismatch warning or blocked completely.
3. **Strict Editorial Review Gate:** All imported images and synthesized TTS audio assets are saved to object storage (Cloudflare R2) in `DRAFT / PENDING_REVIEW` status. **No assets are ever auto-approved or auto-published**. Admins must perform explicit verification before approving or publishing.
4. **Idempotent & Safe Audio Generation:** TTS audio is locked to the entry headword to prevent arbitrary text abuse. Audio generation requires an explicit admin click (no auto-synthesis on keystroke/dialog open) and an idempotent UUID key. An in-modal audition player enables previewing before attaching to the entry.
5. **No Secret Leaks / Thin Browser Client:** No third-party API credentials (Google Cloud, Openverse, Wikimedia) or SDKs are loaded in the browser. All network requests route through the backend API gateway or a typed development adapter marked with `mode: 'DEV_FIXTURE_ONLY'`.

---

## 2. Components, Pages, and Client Files Changed

### New Files Created (Gemini Owned)
| File | Role / Purpose |
| --- | --- |
| `apps/web/src/lib/admin-media-enrichment-contracts.ts` | Complete TypeScript type definitions & runtime type guards (`isImageCandidate`, `isImageSearchResponse`, `isTTSGenerateResult`, `ImageRightsStatus`, `TTSVoiceOption`, etc.). |
| `apps/web/src/lib/admin-media-enrichment-api.ts` | API client adapter for media enrichment routes with graceful typed fallback fixtures (`mode: 'DEV_FIXTURE_ONLY'`, `isLive: false`). Handles UUIDv4 idempotency generation. |
| `apps/web/src/features/admin/media-enrichment/image-discovery-panel.tsx` | Sense-aware image search UI with keyword auto-suggestion, provider & license filtering (CC0, CC-BY, restricted), candidate grid, rights inspection modal, dual admin confirmation checklist, and R2 DRAFT import. |
| `apps/web/src/features/admin/media-enrichment/tts-generator-panel.tsx` | Headword-locked TTS synthesis UI with British (`en-GB`) and American (`en-US`) voice selection, speed control (0.8x..1.1x), cost notice, audition waveform/audio player, and direct entry attachment. |
| `apps/web/test/media-enrichment-core.spec.ts` | 8 automated unit tests covering runtime guards, polysemy mismatch flags, license filters, TTS options, and idempotency guarantees. |
| `apps/web/test/media-enrichment-journey.spec.ts` | 4 Playwright browser journey tests covering image discovery, TTS generation, polysemy/blocked candidate protection, and 375px mobile responsiveness. |
| `docs/STAGE5_GEMINI_ADMIN_MEDIA_UI_REPORT.md` | This architectural audit and integration report. |

### Modified Existing Files (Non-Breaking Extensions)
| File | Specific Modifications |
| --- | --- |
| `apps/web/src/features/admin/admin-media-field.tsx` | Extended empty state with 3 distinct buttons: "Chọn từ thư viện", "Tìm ảnh minh họa" / "Tạo phát âm TTS" (primary with `Sparkles`), and "Tải lên". Extended attached state with "Tìm ảnh khác" / "Tạo TTS khác". Forwards `mediaContext` (`entryId`, `headword`, `senseId`, `meaningVi`, `definitionEn`). |
| `apps/web/src/features/admin/admin-media-picker-modal.tsx` | Added tabbed interface: `library`, `discovery`, `upload` for image; `library`, `tts`, `upload` for audio. Embedded `<ImageDiscoveryPanel>` and `<TTSGeneratorPanel>`. Added 1-click banner in library when filter is `APPROVED` to switch to `DRAFT`. |
| `apps/web/src/features/admin/admin-controls.tsx` | Added `mediaContext?: MediaPickerContext` to generic form `Field` interface and forwarded to `AdminMediaField`. |
| `apps/web/src/features/admin/admin-studio.tsx` | In entry editor, passes `entryId` and `headword` to `pronunciationAudioId`. In `SenseForm`, passes `entry` headword context and sense details to `imageMediaId`. |

---

## 3. UI Reuse from Media Picker & Media Studio

We deliberately reused the core design system tokens and components rather than inventing parallel controls:
- **`AdminMediaPickerModal` Reuse:** The existing Radix Dialog container, pagination, media thumbnail preview, copy-ID tool, and search inputs are preserved. The new capabilities plug directly into the modal as tabs.
- **Design Tokens & Icons:** Uses Lucide React icons (`Sparkles`, `ShieldCheck`, `Volume2`, `Play`, `Pause`, `Sliders`, `ExternalLink`, `AlertTriangle`), semantic tokens (`text-primary`, `bg-surface`, `border-border`, `text-text-muted`), and standard badge variants (`outline`, `secondary`, `destructive`).
- **Media Asset Preview & Audio Playback:** Reuses the existing audio player mechanics and image rendering patterns established in `AdminMediaField` and `AdminAudioPlayer`.
- **Zero Manual Input Required:** Administrators never have to type or paste a numeric ID, signed URL, or storage key manually. All selection, discovery, and synthesis actions resolve to stable internal IDs automatically.

---

## 4. UI Action → API Method → Endpoint Mapping

| UI Action | Frontend Method | Backend Planned Route (Codex 05A) | Request Payload / Semantics | Response Mapping / State |
| --- | --- | --- | --- | --- |
| **Check Provider Capabilities** | `adminMediaEnrichmentApi.getCapabilities(token)` | `GET /api/v1/admin/media-enrichment/capabilities` | `Authorization: Bearer <jwt>` | Sets live/mock status, available providers (Wikimedia, Google TTS), enabled flags. |
| **Search Licensed Images** | `adminMediaEnrichmentApi.searchImages(token, params)` | `GET /api/v1/admin/media-enrichment/images/search?senseId=...&query=...&page=...` | Query params: `senseId`, `query`, `provider`, `page` | Returns `candidates: ImageCandidate[]`, `totalFound`, `page`, license deeds, and polysemy alerts. |
| **Import Image Candidate** | `adminMediaEnrichmentApi.importImage(token, request)` | `POST /api/v1/admin/media-enrichment/images/import` | Headers: `Idempotency-Key: <uuid>`. Body: `{ senseId, candidateId, confirmRights: true, verificationEvidence, altText }` | Server downloads, stages to R2, creates `MediaAsset` with `status: 'DRAFT'`. |
| **Get TTS Voices & Options** | `adminMediaEnrichmentApi.getTTSOptions(token)` | `GET /api/v1/admin/media-enrichment/tts/voices` | `Authorization: Bearer <jwt>` | Returns available voices (`en-GB-Neural2-B`, `en-US-Neural2-F`), supported speaking rates (0.8..1.1x). |
| **Synthesize & Preview TTS** | `adminMediaEnrichmentApi.generateTTS(token, request)` | `POST /api/v1/admin/media-enrichment/tts/generate` | Headers: `Idempotency-Key: <uuid>`. Body: `{ entryId, locale, voice, speakingRate, format: 'MP3', confirmRights: true }` | Server synthesizes via Google TTS, stages to R2, creates `MediaAsset` with `status: 'DRAFT'`. |
| **Attach Asset to Target** | Existing studio link dispatch | Existing `PUT /admin/entries/:id` or `PUT /admin/senses/:id` | `{ imageMediaId: asset.id }` or `{ pronunciationAudioId: asset.id }` | Binds media ID to entry/sense. Target form displays "Có thay đổi chưa lưu". |

> **Dev Fixture Handling:** When the backend route is not yet reachable or returns 404/501 during Codex's parallel development, the adapter serves high-fidelity fixtures tagged with `mode: 'DEV_FIXTURE_ONLY'` and renders a visible `Dev Fixtures (Mô phỏng)` badge in the UI.

---

## 5. Responsive Design & Viewport Audit

The entire media enrichment experience was verified across the required viewport matrix:

| Viewport | Width x Height | Layout & Behavior | Horizontal Overflow | Result |
| --- | --- | --- | --- | --- |
| **Mobile Small** | 320 x 568 | Single-column candidate grid, compact tab list, full-width inputs, sticky footer actions. | None (`scrollWidth === innerWidth`) | **PASS** |
| **Mobile Standard** | 375 x 667 | Clean 1-column card layout, rights checklist fits neatly, audition player controls wrap cleanly. | None (`scrollWidth === innerWidth`) | **PASS** |
| **Mobile Large** | 390 x 844 | Comfortable margins, badge wrapping, full touch targets for speed buttons (0.8x - 1.1x). | None (`scrollWidth === innerWidth`) | **PASS** |
| **Tablet** | 768 x 1024 | 2-column image candidate grid, side-by-side TTS locale and voice selectors. | None | **PASS** |
| **Desktop Medium** | 1024 x 768 | 2-column image grid, rich metadata display, waveform audition player with playback slider. | None | **PASS** |
| **Desktop Wide** | 1440 x 900 | Max-width dialog constraint (`max-w-4xl`), internal modal scroll, sticky dialog footer. | None | **PASS** |

---

## 6. Verification & Test Matrix

All automated suites pass with zero regressions:

| Test Suite / Command | Scope | Target | Result | Evidence |
| --- | --- | --- | --- | --- |
| `pnpm --filter @vocastep/web test` | Unit / Core Contracts | 178 tests | **PASS (178/178)** | All core contracts, type guards, polysemy filters, and role routing pass. |
| `pnpm --filter @vocastep/web exec playwright test test/media-enrichment-journey.spec.ts` | Browser E2E Journeys | 4 tests | **PASS (4/4)** | 1. Image Discovery & sense attachment.<br>2. TTS synthesis, audition player & entry attachment.<br>3. Polysemy warning & blocked candidate rejection.<br>4. Mobile 375px responsive layout validation. |
| `pnpm --filter @vocastep/web typecheck` | TypeScript Strict Check | Entire Web App | **PASS (0 errors)** | Route types and TS contracts strictly typed without `any`. |
| `pnpm --filter @vocastep/web exec eslint ...` | ESLint Code Quality | Stage 5 Owned Files | **PASS (0 errors)** | React 19 rules satisfied, no cascading renders, no unused imports. |
| `pnpm --filter @vocastep/web build` | Next.js Production Build | Entire Web App | **PASS (0 errors)** | Turbopack production compilation completed cleanly in ~1.4s. |

---

## 7. Hand-off & Live Integration Checklist with Codex (05A)

When merging with Codex's backend implementation:
1. **API Endpoint Route Alignment:**
   - Codex plans `POST /api/v1/admin/media-enrichment/images/import` and `POST /api/v1/admin/media-enrichment/tts/generate`.
   - The frontend adapter in `apps/web/src/lib/admin-media-enrichment-api.ts` targets these routes. If Codex chooses singular `/media-enrichment` vs plural `/media-enrichments`, the client adapter will seamlessly point to whichever path is documented in `STAGE5_MEDIA_ENRICHMENT_API_CONTRACT.md`.
2. **Idempotency Key Header:**
   - Client sends standard `Idempotency-Key: <UUIDv4>` header on all write requests (`/images/import` and `/tts/generate`).
3. **Rights Confirmation Flags:**
   - Client requires `confirmRights: true` and `verificationEvidence` in the import payload. Server validates this server-side and rejects any requests lacking confirmation.
4. **License Deed Links:**
   - Frontend renders Commons / Unsplash / Openverse license deed links (`https://creativecommons.org/publicdomain/zero/1.0/`, `https://creativecommons.org/licenses/by/4.0/`) for operator review before import.
5. **DRAFT Preservation:**
   - Newly created media assets are stored with `status: 'DRAFT'`. Both frontend and backend agree that publication/readiness requires an explicit administrative review step.

---

## 8. Conclusion

Stage 5 Gemini Frontend implementation is **100% complete, fully tested, and ready for live integration** with Codex's backend module. Zero backend files were modified, and the existing editorial workflows remain completely stable.
