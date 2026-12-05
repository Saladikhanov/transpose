export const tree = {
  component: 'Centered',
  children: [
    {
      component: 'Stack',
      props: { gap: '6' },
      children: [
        { component: 'Heading', props: { level: 1 }, children: ['Sign in'] },
        {
          component: 'FormField',
          props: { label: 'Email' },
          children: [{ component: 'Input', props: { type: 'email' } }],
        },
        { component: 'Button', props: { variant: 'primary' }, children: ['Continue'] },
      ],
    },
  ],
};
export const BUTTON = '/children/0/children/2';
export const FIELD = '/children/0/children/1';
