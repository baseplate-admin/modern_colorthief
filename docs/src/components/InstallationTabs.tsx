import type { CSSProperties, ReactNode } from 'react';

// Match the order of the installation tabs.
const logos = ['python', 'ruby', 'nodejs', 'java', 'kotlin', 'php', 'wasm'];
const icons = Object.fromEntries(
    logos.map((logo) => [
        `--${logo}`,
        `url("${import.meta.env.PUBLIC_DOCS_BASE}language-logos/${logo}.svg")`,
    ])
) as CSSProperties;

export default function InstallationTabs({ children }: { children: ReactNode }) {
    return (
        <div
            className={`
              **:[[role=tab]]:before:size-5
              **:[[role=tab]]:before:flex-none
              **:[[role=tab]]:before:[background:var(--tab-logo)_center/contain_no-repeat]
              [&_[role=tab]:nth-child(1)]:[--tab-logo:var(--python)]
              [&_[role=tab]:nth-child(2)]:[--tab-logo:var(--ruby)]
              [&_[role=tab]:nth-child(3)]:[--tab-logo:var(--nodejs)]
              [&_[role=tab]:nth-child(4)]:before:w-11
              [&_[role=tab]:nth-child(4)]:before:[background:var(--java)_left_center/1.25rem_no-repeat,var(--kotlin)_right_center/1.25rem_no-repeat]
              [&_[role=tab]:nth-child(5)]:[--tab-logo:var(--php)]
              [&_[role=tab]:nth-child(6)]:[--tab-logo:var(--wasm)]
      `}
            style={icons}
        >
            {children}
        </div>
    );
}
