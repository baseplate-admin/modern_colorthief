import { useStaticSearch } from 'fumadocs-core/search/client';
import {
    SearchDialog,
    SearchDialogClose,
    SearchDialogContent,
    SearchDialogHeader,
    SearchDialogInput,
    SearchDialogList,
    SearchDialogOverlay,
} from 'fumadocs-ui/components/dialog/search';

import type { ComponentProps } from 'react';

export default function DocsSearch(
    props: Pick<ComponentProps<typeof SearchDialog>, 'open' | 'onOpenChange'>
) {
    const search = useStaticSearch({ from: import.meta.env.PUBLIC_DOCS_BASE + 'search.json' });
    return (
        <SearchDialog {...props} {...search}>
            <SearchDialogOverlay />
            <SearchDialogContent>
                <SearchDialogHeader>
                    <SearchDialogInput />
                    <SearchDialogClose />
                </SearchDialogHeader>
                <SearchDialogList />
            </SearchDialogContent>
        </SearchDialog>
    );
}
