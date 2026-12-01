import type { TreeNode } from '../types.ts';

/** A sign-in screen. Used by renderer and codegen tests. */
export const signInTree: TreeNode = {
  component: 'Centered',
  children: [
    { component: 'Heading', props: { level: 1 }, children: ['Sign in'] },
    { component: 'Text', props: { tone: 'muted' }, children: ['Use the email you signed up with.'] },
    {
      component: 'FormField',
      props: { label: 'Email', hint: 'We never share it.' },
      children: [{ component: 'Input', props: { type: 'email', name: 'email', autoComplete: 'email' } }],
    },
    { component: 'Checkbox', props: { label: 'Keep me signed in', name: 'remember' } },
    {
      component: 'Button',
      props: { variant: 'primary', width: 'full', type: 'submit' },
      children: ['Continue'],
    },
  ],
};

/** A settings section with a slot and a dialog. Used by renderer and codegen tests. */
export const billingTree: TreeNode = {
  component: 'Panel',
  props: { title: 'Billing', description: 'Your plan renews on 1 January.' },
  slots: {
    actions: [
      {
        component: 'Dialog',
        props: { title: 'Cancel plan?', description: 'You keep access until 31 December.' },
        slots: {
          trigger: [{ component: 'Button', children: ['Cancel plan'] }],
          actions: [{ component: 'Button', props: { variant: 'primary' }, children: ['Keep plan'] }],
        },
      },
    ],
  },
  children: [
    {
      component: 'Stack',
      props: { gap: '2' },
      children: [
        {
          component: 'Inline',
          props: { gap: '2' },
          children: [
            { component: 'Text', props: { weight: 'medium' }, children: ['Pro plan'] },
            { component: 'Badge', props: { tone: 'accent' }, children: ['Active'] },
          ],
        },
        {
          component: 'Text',
          props: { size: 'caption', tone: 'muted' },
          children: ['Next payment: 120 EUR.'],
        },
      ],
    },
  ],
};
