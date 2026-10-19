/** 关卡时间轴汇总出口（3 关全量） */
import { stage1 } from './stage1.js';
import { stage2 } from './stage2.js';
import { stage3 } from './stage3.js';

export const STAGES = [stage1, stage2, stage3];
export const STAGE_BY_ID = { 1: stage1, 2: stage2, 3: stage3 };

export function stageById(id) { return STAGE_BY_ID[id] || STAGES[0]; }
export function stageCount() { return STAGES.length; }
