export { labelSchema, loadDataset, sourceHashOf, DATASET_DIR } from './dataset.ts';
export type { Label, LabelElement, DatasetEntry } from './dataset.ts';
export { normalizeText, scoreAnalyze } from './scorers/analyze-score.ts';
export type { AnalyzeScore, FoundElement } from './scorers/analyze-score.ts';
export { scoreMap } from './scorers/map-score.ts';
export type { MapScore, MapScoreInput } from './scorers/map-score.ts';
export { MIN_TOUCH_TARGET_PX, scoreQuality } from './scorers/quality-score.ts';
export type { AxeViolation, QualityScore, TargetBox } from './scorers/quality-score.ts';
