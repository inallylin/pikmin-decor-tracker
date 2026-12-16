import { z } from 'zod'
import { COLOR_CODES } from '../colors'
import { PIKMIN_STATUSES } from '../status'

export const ColorCodeSchema = z.enum(COLOR_CODES)
export const PikminStatusSchema = z.enum(PIKMIN_STATUSES)

/**
 * 主資料 id（category、variant 共用命名空間）：seed 中手動指定，
 * 只能使用小寫英數字與連字號，一經使用永久不變。
 */
export const CATALOG_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
export const CATALOG_ID_MAX_LENGTH = 64
export const CatalogIdSchema = z.string().max(CATALOG_ID_MAX_LENGTH).regex(CATALOG_ID_PATTERN)

/** 帶時區的 ISO 8601 時間字串 */
export const DateTimeSchema = z.iso.datetime({ offset: true })
