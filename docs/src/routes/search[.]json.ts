import { createFileRoute } from '@tanstack/react-router';
import { createFromSource } from 'fumadocs-core/search/server';
import { source } from '@/source';

const { staticGET } = createFromSource(source);

export const Route = createFileRoute('/search.json')({
    server: { handlers: { GET: () => staticGET() } },
});
