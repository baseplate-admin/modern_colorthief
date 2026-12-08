import type { CSSProperties, ReactNode } from 'react';

// Match the order of the Starlight installation tabs.
const logos = ['python', 'ruby', 'nodejs', 'java', 'kotlin', 'php', 'wasm'];
const icons = Object.fromEntries(
    logos.map((logo) => [
        `--${logo}`,
        `url("${import.meta.env.BASE_URL}language-logos/${logo}.svg")`,
    ])
) as CSSProperties;

export default function InstallationTabs({ children }: { children: ReactNode }) {
    return (
        <div
            className={`
              **:[[role=tab]]:before:size-5
              **:[[role=tab]]:before:flex-none
              **:[[role=tab]]:before:[background:var(--tab-logo)_center/contain_no-repeat]
              [&_.tab:nth-child(1)_[role=tab]]:[--tab-logo:var(--python)]
              [&_.tab:nth-child(2)_[role=tab]]:[--tab-logo:var(--ruby)]
              [&_.tab:nth-child(3)_[role=tab]]:[--tab-logo:var(--nodejs)]
              [&_.tab:nth-child(4)_[role=tab]]:before:w-11
              [&_.tab:nth-child(4)_[role=tab]]:before:[background:var(--java)_left_center/1.25rem_no-repeat,var(--kotlin)_right_center/1.25rem_no-repeat]
              [&_.tab:nth-child(5)_[role=tab]]:[--tab-logo:var(--php)]
              [&_.tab:nth-child(6)_[role=tab]]:[--tab-logo:var(--wasm)]
      `}
            style={icons}
        >
            {children}
        </div>
    );
}
