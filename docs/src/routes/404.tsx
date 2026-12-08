import { createFileRoute } from '@tanstack/react-router';
import { NotFound } from './__root';

export const Route = createFileRoute('/404')({
    head: () => ({ meta: [{ title: 'Page not found | Modern Colorthief' }] }),
    component: NotFound,
});
