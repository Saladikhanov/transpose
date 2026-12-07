import { clickableNodes, linkIsValid, outlineOf, type FlowLink } from '@transpose/manifest';
import { z } from 'zod';

const MAX_LINKS = 100;
const MAX_REASON_CHARS = 200;

/** One built screen of a flow, in the order of the flow. */
export interface FlowScreen {
  readonly id: string;
  readonly position: number;
  readonly tree: unknown;
}

/** A link that the model proposed and that passed the checks. `reason` says why, for the person who reviews it. */
export interface ProposedLink extends FlowLink {
  readonly reason: string;
}

const answerSchema = z.strictObject({
  links: z
    .array(
      z.strictObject({
        from: z.number().int(),
        pointer: z.string().max(500),
        to: z.number().int(),
        reason: z
          .string()
          .trim()
          .min(1, 'Write one short sentence that says why.')
          .max(MAX_REASON_CHARS, `Write the reason in at most ${String(MAX_REASON_CHARS)} characters.`),
      }),
    )
    .max(MAX_LINKS, `Give at most ${String(MAX_LINKS)} links.`),
});

type Check =
  | { readonly ok: true; readonly links: ProposedLink[]; readonly dropped: number }
  | { readonly ok: false; readonly lines: string[] };

/**
 * Writes the screens for the model as text and nothing else: the number of each screen, its first heading and its
 * controls with their pointers. The model gets no image and no other part of the tree (plan 008, links).
 */
export function describeScreens(screens: readonly FlowScreen[]): string {
  return screens
    .map(({ tree, position }) => {
      const heading = outlineOf(tree).find((item) => item.component === 'Heading')?.text;
      const controls = clickableNodes(tree).map(
        (node) => `- ${node.path}: ${node.component} ${JSON.stringify(node.text ?? '')}`,
      );
      return [
        `Screen ${String(position + 1)}. First heading: ${heading === undefined ? 'none' : JSON.stringify(heading)}`,
        controls.length > 0 ? `Controls:\n${controls.join('\n')}` : 'Controls: none',
      ].join('\n');
    })
    .join('\n\n');
}

/**
 * Checks what the model wrote. A wrong shape goes back to the model as repair lines. A link that has the right shape
 * but cannot be used is dropped and counted, and the page says how many: the screen or the control does not exist, the
 * link leads to its own screen, or the control already has a link. The model uses screen numbers; they become ids here.
 */
export function checkLinks(object: unknown, screens: readonly FlowScreen[]): Check {
  if (typeof object === 'string') return { ok: false, lines: ['answer: The answer is not valid JSON.'] };
  const answer = answerSchema.safeParse(object);
  if (!answer.success) {
    return {
      ok: false,
      lines: answer.error.issues.map((issue) => `${issue.path.join('/') || 'answer'}: ${issue.message}`),
    };
  }
  const byNumber = new Map(screens.map((screen) => [screen.position + 1, screen]));
  const controls = new Map(
    screens.map((screen) => [screen.id, new Set(clickableNodes(screen.tree).map((node) => node.path))]),
  );
  const used = new Set<string>();
  const links: ProposedLink[] = [];
  for (const link of answer.data.links) {
    const from = byNumber.get(link.from);
    const to = byNumber.get(link.to);
    const key = `${String(link.from)} ${link.pointer}`;
    const usable =
      from !== undefined &&
      to !== undefined &&
      from.id !== to.id &&
      controls.get(from.id)?.has(link.pointer) === true &&
      !used.has(key);
    if (!usable) continue;
    used.add(key);
    links.push({ fromScreenId: from.id, pointer: link.pointer, toScreenId: to.id, reason: link.reason });
  }
  return { ok: true, links, dropped: answer.data.links.length - links.length };
}

/**
 * Checks the links that the person confirmed, against the screens of the project as they are now.
 * Returns one line for each problem, with the number of the link; no line means every link can be saved.
 */
export function savedLinkIssues(links: readonly FlowLink[], screens: readonly FlowScreen[]): string[] {
  const trees = new Map(screens.map((screen) => [screen.id, screen.tree]));
  const used = new Set<string>();
  const issues: string[] = [];
  links.forEach((link, index) => {
    const label = `link ${String(index + 1)}`;
    const key = `${link.fromScreenId} ${link.pointer}`;
    if (!trees.has(link.fromScreenId) || !trees.has(link.toScreenId)) {
      issues.push(`${label}: A screen of the link is not in this project, or it is not built.`);
    } else if (link.fromScreenId === link.toScreenId) {
      issues.push(`${label}: A link cannot lead to its own screen.`);
    } else if (!linkIsValid(trees.get(link.fromScreenId), link)) {
      issues.push(`${label}: The control is not a button of its screen. Choose it again.`);
    } else if (used.has(key)) {
      issues.push(`${label}: The control already has a link.`);
    }
    used.add(key);
  });
  return issues;
}
