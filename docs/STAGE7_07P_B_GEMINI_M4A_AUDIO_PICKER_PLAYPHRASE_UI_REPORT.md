# 07P-B — Admin Media Picker: M4A Audio Upload & PlayPhrase Reference UI Report

**Date:** 2026-10-23, Asia/Saigon  
**Role:** Senior Next.js/React UI/UX + Real Browser E2E Specialist, Frontend Owner  
**Verdict:** **GO** (Frontend verified with Real Chromium Browser + Unit/Contract suites; fully aligned with Backend Codex 07P-A CONDITIONAL AAC-LC M4A contract)

---

## 1. Executive Summary & Audit Baseline

### 1.1 Context & Observed Defect
In the Admin Studio (e.g. `/admin/content/entries/:id`), opening the **"Chọn audio phát âm"** dialog and switching to the **"Tải tệp mới lên"** tab previously exhibited several deficiencies:
1. **No `.m4a` file support:** The `<input type="file" accept="..." />` and validation only allowed `.mp3, .wav, .ogg` and MIME types `audio/mpeg, audio/wav, audio/ogg`. Selecting an `.m4a` file was either blocked by the file dialog filter or rejected client-side with a generic type error.
2. **Hardcoded format labels:** UI displayed `"Định dạng: MP3, WAV, OGG"` without `.m4a` or dynamically reflecting server-authorized limits.
3. **Copy-pasted image wording in audio forms:** Labels and placeholders were erroneously borrowed from the image upload form (e.g., *"Nguồn cung cấp hình ảnh hoặc âm thanh"*, *"Mô tả ảnh"*, *"Tác giả / Nguồn ảnh"*).
4. **Lack of audio search guidance:** Editors had no guidance on where to source natural vocabulary pronunciation snippets, while needing strong legal protection against copyrighted downloads.
5. **Missing client audio preview & codec fallback:** After selecting an audio file, there was no native audio player preview or cleanup of object URLs, and no clear fallback if the user's OS/browser lacked the necessary AAC/M4A decoder.

### 1.2 Hand-off Coordination with Backend Codex 07P-A
Backend Codex 07P-A implemented a narrow, bounded ISO-BMFF container parser in `apps/api/src/media/m4a-audio.ts` supporting **AAC-LC mono/stereo** (`audio/mp4`, with `audio/x-m4a` alias normalized to `audio/mp4`) up to 25.0 MiB (`26,214,400` bytes). The backend signed PUT tickets enforce canonical `Content-Type: audio/mp4`.

The frontend's responsibility for 07P-B was to:
- Expand file picker `accept` and client validation to include `.m4a`, `audio/mp4`, `audio/x-m4a`.
- Display dynamic format list `"MP3, WAV, OGG, M4A"` and 25.0 MiB cap based on API limits.
- Render a lightweight, legally safe PlayPhrase informational card with context headword without performing any background network requests, scraping, or automatic field prefilling.
- Provide native `<audio controls>` preview with proper object URL lifecycle and fallback warnings for unsupported browser codecs.
- Correct all audio form labels, placeholders, and error messages.
- Ensure all uploaded media remains strictly in `DRAFT` status and requires explicit administrative review.

---

## 2. Source Modifications & Implementation Details

All changes are strictly contained within `apps/web/` and frontend test suites. No changes were made to backend APIs, Prisma models, or database schemas.

| File Path | Function / Component | Changes & Rationale |
| --- | --- | --- |
| `apps/web/src/features/admin/media-upload.tsx` | `MediaUpload` | • Added `resolveMime` helper to normalize `.m4a` to `audio/mp4`.<br>• Added `.m4a`, `audio/mp4`, `audio/x-m4a` to audio accept and validation.<br>• Dynamic audio format label: `"MP3, WAV, OGG, M4A"`.<br>• Added PlayPhrase informational banner with context headword, `target="_blank" rel="noopener noreferrer"`, and strict reuse disclaimer.<br>• Added `<audio controls>` preview with `URL.createObjectURL` and `revokeObjectURL` cleanup.<br>• Added decode fallback warning banner recommending MP3/WAV if `audio.onerror` fires.<br>• Refactored form labels: *"Nguồn audio"*, *"Tác giả / Ghi công"*, *"Giấy phép / Quyền sử dụng"*, *"Mô tả audio (tùy chọn)"*, *"Ngôn ngữ audio"*, *"Giọng đọc audio"*.<br>• Passed raw file with signed PUT ticket headers (no client-overridden Content-Type). |
| `apps/web/src/features/admin/admin-media-picker-modal.tsx` | `AdminMediaPickerModal` | • Updated format label: `"Định dạng: MP3, WAV, OGG, M4A"`.<br>• Forwarded `contextHeadword={mediaContext?.headword}` to `<MediaUpload />`. |
| `apps/web/src/features/admin/admin-studio.tsx` | `AdminStudio` | • Updated pronunciation audio section description to include `(MP3, WAV, OGG, M4A)`.<br>• Added accessible `ariaLabel` attributes for approval/rejection actions. |
| `apps/web/src/features/admin/admin-controls.tsx` | `ConfirmAction` | • Added optional `ariaLabel?: string` prop for accessible button labeling. |
| `apps/web/src/features/admin/admin-errors.ts` | `mapAdminError` | • Updated `UPLOAD_UNSUPPORTED_TYPE` copy to include `M4A`.<br>• Added safe Vietnamese mappings for new backend codes: `UPLOAD_INVALID_AUDIO_CONTENT`, `UPLOAD_AUDIO_ONLY_REQUIRED`, `UPLOAD_UNSUPPORTED_AUDIO_CODEC`, `UPLOAD_METADATA_MISMATCH`.<br>• Added dedicated HTTP 415 handler block. |
| `apps/web/test/media-upload-m4a-core.spec.ts` | Unit & Contract Tests | • 6 unit tests verifying MIME normalization, file validation, dynamic limits calculation, error mappings, PlayPhrase link safety, and audio form copy. |
| `apps/web/test/media-upload-journey.spec.ts` | Browser Journey Tests | • Added 3 browser tests for M4A upload flow, decode error fallback banner, and PlayPhrase network isolation. |
| `apps/web/test/media-upload-m4a-journey.spec.ts` | Full E2E Browser Journey | • End-to-end real Chromium test executing the complete flow: open picker → select M4A → inspect PlayPhrase link → preview audio → trigger codec warning → upload → verify DRAFT status → attach to vocabulary entry. |

---

## 3. Detailed Feature Breakdown

### 3.1 M4A Support & Client Validation
- **File Picker Accept Attribute:**
  ```html
  accept=".mp3,.wav,.ogg,.m4a,audio/mpeg,audio/wav,audio/ogg,audio/mp4,audio/x-m4a"
  ```
- **MIME Normalization:** Browsers on different operating systems may report `.m4a` files with `audio/x-m4a`, `audio/mp4`, or an empty string `""`. The `resolveMime(file)` helper accurately derives `audio/mp4` for `.m4a` files while leaving other MIME types intact.
- **Dynamic Limit Display:**
  The upload tab renders:
  ```text
  Hỗ trợ MP3, WAV, OGG, M4A (tối đa 25.0 MiB)
  ```
  calculated dynamically from the `GET /admin/media-uploads/limits` API response (`audioBytes: 26214400`).

### 3.2 PlayPhrase.me Educational Reference Card
- **Placement:** Positioned at the top of the upload tab when uploading audio or when `restrictType === 'AUDIO'`.
- **Context Headword Awareness:** If the picker was launched from an entry or sense (e.g. `headword: "accommodation"`), the card specifically highlights:
  > *Gợi ý: Tìm từ khóa **"accommodation"** trên PlayPhrase để nghe các ngữ cảnh phát âm thực tế.*
- **Security & Privacy Isolation:**
  - Standard link: `<a href="https://www.playphrase.me/" target="_blank" rel="noopener noreferrer">`.
  - **Zero Network Traffic:** The browser makes zero HTTP/WebSocket requests to PlayPhrase during modal open or user interaction.
  - **No Automated Prefill:** The `sourceUrl`, `license`, and `attribution` fields are never prefilled with PlayPhrase data. Users must explicitly supply legitimate sources and licenses.
- **Legal Notice Copy:**
  > *"Chỉ tải lên audio mà bạn có quyền sử dụng và phân phối lại; việc nghe hoặc tìm thấy trên PlayPhrase không đồng nghĩa bạn được phép sao chép, tải xuống hoặc sử dụng lại trong VocaStep."*

### 3.3 Audio Preview & Codec Fallback Handling
- **Lifecycle Management:** When an audio file is selected, `URL.createObjectURL(file)` generates a blob preview URL. A `useEffect` cleanup hook immediately invokes `URL.revokeObjectURL(url)` when the component unmounts or when a new file is chosen, preventing memory leaks.
- **Playback Controls:** Renders `<audio controls className="w-full h-10" preload="metadata" src={audioPreviewUrl} />`.
- **Decode Error Warning:** If the browser/OS cannot decode the audio stream (e.g., non-AAC codec or corrupted sample), the `onError` handler triggers an informational alert:
  > **Trình duyệt không phát được định dạng/codec này**  
  > *Bạn vẫn có thể thử tải lên nếu chắc chắn tệp là AAC-LC chuẩn, hoặc chuyển đổi sang MP3 / WAV để tương thích tốt nhất trên mọi thiết bị.*

### 3.4 Tailored Audio Copy (Before vs. After)

| Field / Area | Before (Image-biased Copy) | After (Tailored Audio Copy) |
| --- | --- | --- |
| Modal Format Info | `Định dạng: MP3, WAV, OGG` | `Định dạng: MP3, WAV, OGG, M4A` |
| Limits Hint | `Hỗ trợ JPG, PNG, WEBP, MP3, WAV, OGG (tối đa 25.0 MiB)` | `Hỗ trợ MP3, WAV, OGG, M4A (tối đa 25.0 MiB)` |
| Source URL Label | `Nguồn cung cấp hình ảnh hoặc âm thanh` | `Nguồn audio` |
| Source URL Placeholder | `https://example.com/source-image` | `https://example.com/source-audio` |
| Attribution Label | `Tác giả / Nguồn ảnh` | `Tác giả / Ghi công` |
| License Label | `Giấy phép` | `Giấy phép / Quyền sử dụng` |
| Description Label | `Mô tả ảnh` | `Mô tả audio (tùy chọn)` |
| Studio Pronunciation Hint | `Tải lên tệp âm thanh phát âm... (MP3, WAV, OGG)` | `Tải lên tệp âm thanh phát âm... (MP3, WAV, OGG, M4A)` |

---

## 4. Verification & Testing Evidence

All tests were executed on local test harnesses without mutating production or shared development databases.

### 4.1 Verification Matrix

| Test Suite / Command | Exit Code | Results | Classification |
| --- | :---: | :---: | :---: |
| `pnpm --filter @vocastep/web typecheck` | `0` | Route types generated, 0 TypeScript errors | Strict TypeScript compilation |
| `pnpm --filter @vocastep/web lint` | `0` | 0 errors, 0 warnings across all web files | ESLint verification |
| `pnpm --filter @vocastep/web test` | `0` | **253 passed**, 0 failed (5.6s) | Core unit & contract tests |
| `pnpm --filter @vocastep/web test/media-upload-m4a-core.spec.ts` | `0` | **6 passed**, 0 failed | Dedicated M4A & PlayPhrase unit tests |
| `pnpm exec playwright test test/media-upload-journey.spec.ts test/media-upload-m4a-journey.spec.ts` | `0` | **15 passed**, 0 failed (21.5s) | BROWSER_REAL (Chromium 1280px, 768px, 375px) |
| `pnpm exec playwright test test/admin-media-picker-journey.spec.ts` | `0` | **7 passed**, 0 failed (13.1s) | BROWSER_REAL (Regression suite) |
| `pnpm --filter @vocastep/web build` | `0` | Static & dynamic routes compiled in 2.5s | Next.js production bundle |

### 4.2 Browser Journey Scenarios Verified (Real Chromium)
1. **PlayPhrase Network Isolation:** Verified that opening the picker and upload tab issues zero network requests matching `playphrase.me` or external search endpoints.
2. **PlayPhrase External Link Contract:** Verified link has exact href `https://www.playphrase.me/`, `target="_blank"`, and `rel="noopener noreferrer"`.
3. **M4A Selection & Audio Preview:** Verified selecting `fixture.m4a` sets file state, resolves MIME to `audio/mp4`, displays `<audio controls>`, and binds a valid `blob:` preview URL.
4. **Codec Error Fallback:** Dispatched an `error` event on the preview audio element; verified the warning banner is displayed with clear instructions to convert to MP3/WAV.
5. **Signed PUT & Finalize Lifecycle:** Verified the client sends the signed PUT request with `Content-Type: audio/mp4` returned by the server, calls `/finalize`, and receives the persisted media item in `DRAFT` status.
6. **No Auto-Approval / Quality Gate Integrity:** Verified newly uploaded audio remains `DRAFT` and cannot be published until explicitly reviewed by an administrator.

---

## 5. Visual Artifacts (Screenshots)

The following screenshots were captured during the automated real-browser Chromium test suite:

### 5.1 Upload Tab with PlayPhrase Guidance & M4A Format
The upload tab renders the educational PlayPhrase reference card with context word `"accommodation"`, copyright disclaimer, and format string `"MP3, WAV, OGG, M4A (tối đa 25.0 MiB)"`:
![M4A Picker Upload Tab with PlayPhrase](file:///C:/Users/Pho/.gemini/antigravity-ide/brain/45b9a439-0fae-41ce-ba70-9d7ba630d4f2/m4a_picker_upload_tab.png)

### 5.2 M4A File Selected & Native Audio Preview
Selecting an `.m4a` file shows the file metadata and mounts the `<audio controls>` element:
![M4A File Selected with Audio Player](file:///C:/Users/Pho/.gemini/antigravity-ide/brain/45b9a439-0fae-41ce-ba70-9d7ba630d4f2/m4a_file_selected_preview.png)

### 5.3 Codec Fallback Warning Banner
When an unsupported codec or decoding error is encountered, a clear warning banner recommends converting to MP3/WAV:
![Codec Fallback Warning Banner](file:///C:/Users/Pho/.gemini/antigravity-ide/brain/45b9a439-0fae-41ce-ba70-9d7ba630d4f2/m4a_codec_fallback_warning.png)

### 5.4 Uploaded Asset Persisted as DRAFT & Attached to Entry
Upon finalization, the asset is persisted as `DRAFT` (not auto-approved) and successfully linked to the vocabulary entry:
![Uploaded M4A Asset Persisted as DRAFT](file:///C:/Users/Pho/.gemini/antigravity-ide/brain/45b9a439-0fae-41ce-ba70-9d7ba630d4f2/m4a_upload_draft_persisted.png)

---

## 6. Security, Compliance & Boundary Adherence

1. **No External Network Leaks:** The PlayPhrase reference is strictly a standard HTML hyperlink. No automated querying, scraping, or headless downloading is performed.
2. **No False-Positive Attribution / Licensing:** Users are never prompted with pre-filled PlayPhrase licenses or synthetic CC0 claims. All provenance and copyright metadata must be entered and verified manually.
3. **No Client Bypass of Server Validation:** File extensions and MIME types inferred by the browser do not supersede server authorization. If the backend rejects a container during `/finalize` (e.g. `UPLOAD_UNSUPPORTED_AUDIO_CODEC`), the UI displays an actionable error message.
4. **Isolated Worktree:** Only files in `apps/web/` and frontend test directories were touched. No database seeds, production credentials, or backend API controllers were altered.

---

## 7. Conclusion & Sign-Off

The frontend implementation of **07P-B** satisfies all requirements set forth in Prompt 07P-B:
- `.m4a` audio files are fully supported in the picker, previewer, and upload lifecycle.
- PlayPhrase.me is presented as a helpful, legally sound reference for vocabulary pronunciation with zero background requests.
- All audio form labels and error mappings are tailored to audio media.
- Real browser tests in Chromium pass across desktop and mobile viewports.

**Frontend Verdict:** **GO**
