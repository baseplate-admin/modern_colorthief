import { createFromSource } from 'fumadocs-core/search/server';
import { source } from '../../../source';

export const dynamic = 'force-static';

const { staticGET } = createFromSource(source);

export function GET() {
    return staticGET();
}
