const configuredBase = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

export const base = configuredBase ? `${configuredBase.replace(/\/$/, '')}/` : '/';
