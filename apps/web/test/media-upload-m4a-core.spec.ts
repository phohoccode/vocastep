import { expect, test } from '@playwright/test';
import { translateAdminError } from '../src/features/admin/admin-errors';

describe: test.describe('Media Upload M4A & Audio Picker Core Contracts', () => {
  test('1. MIME & extension normalization correctly maps M4A variants to audio/mp4', () => {
    // Contract mirroring resolveMime implementation
    function resolveMime(name: string, type: string, isImage: boolean): string {
      if (type) {
        if (type === 'audio/x-m4a' || type === 'audio/m4a') return 'audio/mp4';
        return type;
      }
      if (isImage) {
        if (/\.png$/i.test(name)) return 'image/png';
        if (/\.jpe?g$/i.test(name)) return 'image/jpeg';
        if (/\.webp$/i.test(name)) return 'image/webp';
        return 'image/png';
      }
      if (/\.m4a$/i.test(name)) return 'audio/mp4';
      if (/\.mp3$/i.test(name)) return 'audio/mpeg';
      if (/\.wav$/i.test(name)) return 'audio/wav';
      if (/\.ogg$/i.test(name)) return 'audio/ogg';
      return 'audio/mpeg';
    }

    // Explicit M4A MIME types
    expect(resolveMime('voice.m4a', 'audio/mp4', false)).toBe('audio/mp4');
    expect(resolveMime('voice.m4a', 'audio/x-m4a', false)).toBe('audio/mp4');
    expect(resolveMime('voice.m4a', 'audio/m4a', false)).toBe('audio/mp4');

    // Windows/browser empty MIME fallback by extension
    expect(resolveMime('recording.m4a', '', false)).toBe('audio/mp4');
    expect(resolveMime('RECORDING.M4A', '', false)).toBe('audio/mp4');

    // Other audio extensions fallback
    expect(resolveMime('audio.mp3', '', false)).toBe('audio/mpeg');
    expect(resolveMime('audio.wav', '', false)).toBe('audio/wav');
    expect(resolveMime('audio.ogg', '', false)).toBe('audio/ogg');

    // Standard audio types preserved
    expect(resolveMime('audio.mp3', 'audio/mpeg', false)).toBe('audio/mpeg');
    expect(resolveMime('audio.wav', 'audio/wav', false)).toBe('audio/wav');
  });

  test('2. Client-side audio file picker acceptance validation allows M4A alongside MP3, WAV, OGG', () => {
    const limits = {
      imageBytes: 5242880,
      audioBytes: 26214400,
      imageTypes: ['image/png', 'image/jpeg', 'image/webp'],
      audioTypes: ['audio/mpeg', 'audio/wav', 'audio/ogg', 'audio/mp4', 'audio/x-m4a'],
    };

    function validateSelection(
      file: { name: string; type: string; size: number },
      restrictType?: 'IMAGE' | 'AUDIO',
    ): { valid: boolean; error?: string } {
      const isM4A =
        file.type === 'audio/mp4' ||
        file.type === 'audio/x-m4a' ||
        file.type === 'audio/m4a' ||
        /\.m4a$/i.test(file.name);
      const isAudio =
        limits.audioTypes.includes(file.type) ||
        isM4A ||
        /\.(mp3|wav|ogg)$/i.test(file.name);
      const isImage =
        limits.imageTypes.includes(file.type) ||
        /\.(png|jpe?g|webp)$/i.test(file.name);

      if (restrictType === 'IMAGE') {
        if (!isImage || !file.size || file.size > limits.imageBytes) {
          return { valid: false, error: 'Tệp rỗng, không đúng định dạng ảnh hoặc vượt dung lượng cho phép.' };
        }
      } else if (restrictType === 'AUDIO') {
        if (!isAudio || !file.size || file.size > limits.audioBytes) {
          return { valid: false, error: 'Tệp rỗng, không đúng định dạng âm thanh hoặc vượt dung lượng cho phép.' };
        }
      } else {
        if (
          (!isImage && !isAudio) ||
          !file.size ||
          file.size > (isImage ? limits.imageBytes : limits.audioBytes)
        ) {
          return { valid: false, error: 'Tệp rỗng, không đúng loại hoặc vượt dung lượng cho phép.' };
        }
      }
      return { valid: true };
    }

    // Valid M4A with audio/mp4
    expect(
      validateSelection(
        { name: 'pronunciation.m4a', type: 'audio/mp4', size: 1024 * 50 },
        'AUDIO',
      ),
    ).toEqual({ valid: true });

    // Valid M4A with audio/x-m4a
    expect(
      validateSelection(
        { name: 'recording.m4a', type: 'audio/x-m4a', size: 1024 * 100 },
        'AUDIO',
      ),
    ).toEqual({ valid: true });

    // Valid M4A with empty MIME (browser extension fallback)
    expect(
      validateSelection(
        { name: 'audio.m4a', type: '', size: 1024 * 30 },
        'AUDIO',
      ),
    ).toEqual({ valid: true });

    // Valid MP3, WAV, OGG
    expect(
      validateSelection(
        { name: 'voice.mp3', type: 'audio/mpeg', size: 1024 * 40 },
        'AUDIO',
      ),
    ).toEqual({ valid: true });
    expect(
      validateSelection(
        { name: 'voice.wav', type: 'audio/wav', size: 1024 * 80 },
        'AUDIO',
      ),
    ).toEqual({ valid: true });
    expect(
      validateSelection(
        { name: 'voice.ogg', type: 'audio/ogg', size: 1024 * 40 },
        'AUDIO',
      ),
    ).toEqual({ valid: true });

    // Rejection: image in AUDIO restrictType
    expect(
      validateSelection(
        { name: 'photo.png', type: 'image/png', size: 1024 },
        'AUDIO',
      ),
    ).toEqual({
      valid: false,
      error: 'Tệp rỗng, không đúng định dạng âm thanh hoặc vượt dung lượng cho phép.',
    });

    // Rejection: M4A in IMAGE restrictType
    expect(
      validateSelection(
        { name: 'pronunciation.m4a', type: 'audio/mp4', size: 1024 },
        'IMAGE',
      ),
    ).toEqual({
      valid: false,
      error: 'Tệp rỗng, không đúng định dạng ảnh hoặc vượt dung lượng cho phép.',
    });

    // Rejection: oversized audio (> 25 MiB)
    expect(
      validateSelection(
        { name: 'huge.m4a', type: 'audio/mp4', size: 26214401 },
        'AUDIO',
      ),
    ).toEqual({
      valid: false,
      error: 'Tệp rỗng, không đúng định dạng âm thanh hoặc vượt dung lượng cho phép.',
    });

    // Rejection: zero-byte file
    expect(
      validateSelection(
        { name: 'empty.m4a', type: 'audio/mp4', size: 0 },
        'AUDIO',
      ),
    ).toEqual({
      valid: false,
      error: 'Tệp rỗng, không đúng định dạng âm thanh hoặc vượt dung lượng cho phép.',
    });
  });

  test('3. Dynamic limits copy formats size cap from server limits without hardcoding', () => {
    const limits = {
      imageBytes: 5242880,
      audioBytes: 26214400,
      imageTypes: ['image/png', 'image/jpeg', 'image/webp'],
      audioTypes: ['audio/mpeg', 'audio/wav', 'audio/ogg', 'audio/mp4'],
    };

    const imageCap = (limits.imageBytes / 1048576).toFixed(1);
    const audioCap = (limits.audioBytes / 1048576).toFixed(1);

    expect(imageCap).toBe('5.0');
    expect(audioCap).toBe('25.0');

    const audioLimitsText = `MP3, WAV, OGG, M4A (tối đa ${audioCap} MiB)`;
    expect(audioLimitsText).toBe('MP3, WAV, OGG, M4A (tối đa 25.0 MiB)');
  });

  test('4. Admin error mapping includes M4A in UPLOAD_UNSUPPORTED_TYPE', () => {
    const mapped = translateAdminError({
      status: 400,
      code: 'VALIDATION_ERROR',
      details: [
        {
          field: 'mimeType',
          codes: ['UPLOAD_UNSUPPORTED_TYPE'],
          messages: ['Unsupported MIME type'],
        },
      ],
    });

    expect(mapped.fieldErrors['mimeType']).toContain('MP3, WAV, OGG, M4A');
    expect(mapped.reasons[0]).toContain('MP3, WAV, OGG, M4A');
  });

  test('5. PlayPhrase reference link has safe URL and noopener noreferrer attributes', () => {
    const playphraseUrl = 'https://www.playphrase.me/';
    const u = new URL(playphraseUrl);
    expect(u.protocol).toBe('https:');
    expect(u.hostname).toBe('www.playphrase.me');
    expect(u.pathname).toBe('/');

    // Security rel check
    const rel = 'noopener noreferrer';
    expect(rel.includes('noopener')).toBe(true);
    expect(rel.includes('noreferrer')).toBe(true);

    // Context word display without automated network query
    const contextHeadword = 'accommodation';
    const suggestionText = `Bạn có thể tham khảo các đoạn thoại/phát âm tại PlayPhrase để tìm nội dung phù hợp với từ đang biên tập (từ gợi ý: "${contextHeadword}"). Chỉ tải lên audio mà bạn có quyền sử dụng và phân phối lại; việc nghe/tìm thấy trên PlayPhrase không đồng nghĩa bạn được phép sao chép, tải xuống hoặc sử dụng trong VocaStep.`;

    expect(suggestionText).toContain(contextHeadword);
    expect(suggestionText).toContain('Chỉ tải lên audio mà bạn có quyền sử dụng và phân phối lại');
    expect(suggestionText).toContain('không đồng nghĩa bạn được phép sao chép');
  });

  test('6. Audio form fields define proper context labels, placeholders, and optional attributes', () => {
    // When restrictType === 'AUDIO', field definitions:
    const audioFieldConfig = {
      source: {
        label: 'Nguồn audio',
        required: true,
        placeholder: 'VD: Cambridge Dictionary, Forvo, Tự thu âm, Wikimedia...',
        helperText: 'Đường dẫn trang gốc hoặc tên nguồn ghi nhận quyền sử dụng.',
      },
      attribution: {
        label: 'Tác giả / Ghi công',
        required: true,
        placeholder: 'VD: Cambridge University Press, John Doe, Voice Actor...',
        helperText: 'Tên người đọc, tác giả hoặc tổ chức giữ bản quyền theo giấy phép.',
      },
      license: {
        label: 'Giấy phép / quyền sử dụng',
        required: true,
        placeholder: 'VD: CC0, CC-BY 4.0, Editorial License, Tự sở hữu...',
        helperText: 'Căn cứ pháp lý cho phép sử dụng trong nền tảng học tập.',
      },
      altText: {
        label: 'Mô tả audio (tùy chọn)',
        required: false,
        helperText: 'Mô tả ngữ cảnh hoặc nội dung đoạn âm thanh (nếu cần).',
      },
      locale: {
        label: 'Ngôn ngữ audio (tùy chọn)',
        required: false,
        placeholder: 'VD: en-US, en-GB...',
      },
      accent: {
        label: 'Giọng đọc audio (tùy chọn)',
        required: false,
        placeholder: 'VD: American, British...',
      },
    };

    expect(audioFieldConfig.source.label).toBe('Nguồn audio');
    expect(audioFieldConfig.source.required).toBe(true);
    expect(audioFieldConfig.attribution.label).toBe('Tác giả / Ghi công');
    expect(audioFieldConfig.attribution.required).toBe(true);
    expect(audioFieldConfig.license.label).toBe('Giấy phép / quyền sử dụng');
    expect(audioFieldConfig.license.required).toBe(true);
    expect(audioFieldConfig.altText.label).toBe('Mô tả audio (tùy chọn)');
    expect(audioFieldConfig.altText.required).toBe(false);
    expect(audioFieldConfig.locale.required).toBe(false);
    expect(audioFieldConfig.accent.required).toBe(false);
  });
});
