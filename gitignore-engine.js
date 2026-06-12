class GitIgnore {
    constructor(patterns) {
        this.patterns = [];

        const defaultPatterns = [
            '^.git/', '^node_modules/', '^.next/', '^target/', '^build/', '^dist/',
            '^.anchor/', '^.dbrun/', '\\.DS_Store$', '\\.env.*', '\\.pnp.*',
            'package-lock.json', 'yarn.lock', 'pnpm-lock.yaml', 'Cargo.lock',
            '^.vscode/', '^.idea/'
        ];

        patterns.split('\n')
            .map(line => line.trim())
            .filter(line => line && !line.startsWith('#'))
            .forEach(pattern => {
                const isNegation = pattern.startsWith('!');
                let p = isNegation ? pattern.slice(1) : pattern;
                p = p.replace(/\/+$/, '');

                const isAbsolute = p.startsWith('/');
                p = p.replace(/^\/+/, '');

                let regex = p
                    .replace(/\./g, '\\.')
                    .replace(/\*\*/g, '___GLOBSTAR___')
                    .replace(/\*/g, '[^/]*')
                    .replace(/\?/g, '[^/]')
                    .replace(/___GLOBSTAR___/g, '.*');

                let fullPattern = isAbsolute ? `^${regex}(?:$|/)` : `(?:^|/)${regex}(?:$|/)`;

                try {
                    this.patterns.push({
                        regex: new RegExp(fullPattern),
                        isNegation: isNegation
                    });
                } catch (e) {
                    console.error("Invalid regex in .gitignore:", p);
                }
            });

        defaultPatterns.forEach(p => {
            this.patterns.push({ regex: new RegExp(p), isNegation: false });
        });
    }

    ignores(path) {
        const normalizedPath = path.replace(/^\/+/, '').replace(/\/+$/, '');
        let ignored = false;

        for (const pattern of this.patterns) {
            if (pattern.regex.test(normalizedPath)) {
                ignored = !pattern.isNegation;
            }
        }
        return ignored;
    }
}