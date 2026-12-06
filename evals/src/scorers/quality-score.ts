/** The smallest touch target in CSS pixels (spec section 9, quality floor). */
export const MIN_TOUCH_TARGET_PX = 44;

/** One violation in the result of axe-core. Only the fields that the scorer reads. */
export interface AxeViolation {
  readonly id: string;
  readonly impact?: 'minor' | 'moderate' | 'serious' | 'critical' | null | undefined;
}

/** The size of one control that a person taps, as the browser measured it. */
export interface TargetBox {
  readonly name: string;
  readonly width: number;
  readonly height: number;
}

/** The result of the quality floor for one rendered screen. */
export interface QualityScore {
  /** The number of different rules with impact `serious` or `critical`. A rule that appears twice counts once. */
  readonly seriousViolations: number;
  readonly smallTargets: readonly TargetBox[];
  readonly pass: boolean;
}

/** Scores a rendered screen from the axe result and the measured boxes. The browser work is the runner's job. */
export function scoreQuality(
  violations: readonly AxeViolation[],
  targets: readonly TargetBox[],
): QualityScore {
  const seriousViolations = new Set(
    violations
      .filter((violation) => violation.impact === 'serious' || violation.impact === 'critical')
      .map((violation) => violation.id),
  ).size;
  const smallTargets = targets.filter(
    (target) => target.width < MIN_TOUCH_TARGET_PX || target.height < MIN_TOUCH_TARGET_PX,
  );
  return { seriousViolations, smallTargets, pass: seriousViolations === 0 && smallTargets.length === 0 };
}
