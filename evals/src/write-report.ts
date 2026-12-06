import { writeFileSync } from 'node:fs';
import { renderReport, REPORT_PATH } from './report.ts';
import { latestResultsPath, readResults } from './results.ts';
import { readThresholds } from './thresholds.ts';

const path = latestResultsPath();
if (path === undefined) throw new Error('There is no results file. Run: pnpm --filter @transpose/evals eval');
writeFileSync(REPORT_PATH, renderReport(readResults(path), readThresholds()));
console.log(`Wrote ${REPORT_PATH} from ${path}.`);
