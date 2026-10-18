import { api, ApiClientError } from './api-client';
import { CEFR_CODES, type CefrLevel } from './types';

/** Allowed codes/order are product policy; labels and descriptions come from the API. */
export async function loadLevels(): Promise<CefrLevel[]> {
  const { data } = await api.levels();
  if (
    !Array.isArray(data) ||
    data.length !== CEFR_CODES.length ||
    CEFR_CODES.some(
      (code) => data.filter((item) => item.code === code).length !== 1,
    )
  ) {
    throw new ApiClientError(
      200,
      'INVALID_RESPONSE',
      'Danh mục trình độ không hợp lệ.',
    );
  }
  return [...data].sort(
    (a, b) => CEFR_CODES.indexOf(a.code) - CEFR_CODES.indexOf(b.code),
  );
}

export const levelHelp = {
  PRE_A1: 'Bắt đầu với những từ quen thuộc nhất.',
  A1: 'Từ vựng cho các nhu cầu hằng ngày.',
  A2: 'Con người, địa điểm và thói quen quen thuộc.',
  B1: 'Chia sẻ trải nghiệm và ý kiến thường ngày.',
  B2: 'Diễn đạt ý tưởng với từ vựng chính xác hơn.',
  C1: 'Sử dụng từ linh hoạt trong chủ đề phức tạp.',
  C2: 'Khám phá sắc thái và ý nghĩa tinh tế.',
} as const;
