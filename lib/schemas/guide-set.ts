import { z } from 'zod'

export const GUIDE_SET_NAME_MAX_LENGTH = 40

export const guideSetNameSchema = z
  .string()
  .trim()
  .min(1, '이름을 입력해 주세요.')
  .max(GUIDE_SET_NAME_MAX_LENGTH, `이름은 ${GUIDE_SET_NAME_MAX_LENGTH}자 이내로 입력해 주세요.`)
