const matter = require('gray-matter');

module.exports = function mdxFrontmatter(source) {
    const { content, data } = matter(source);
    if (typeof data.title !== 'string' || !data.title.trim()) {
        throw new Error(`Missing title in ${this.resourcePath}`);
    }
    return `export const frontmatter = ${JSON.stringify(data)};\n\n${content}`;
};
