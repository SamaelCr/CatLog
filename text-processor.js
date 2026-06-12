function removeComments(path, content) {
    const ext = path.toLowerCase().split('.').pop();
    let result = content;

    // Estilo C / C++ / Java / Dart (/* ... */ y // ...)
    if (['rs', 'js', 'jsx', 'ts', 'tsx', 'go', 'java', 'cpp', 'hpp', 'c', 'h', 'cs', 'php', 'swift', 'kt', 'kts', 'dart', 'scala', 'groovy', 'sol', 'vue', 'svelte'].includes(ext)) {
        result = result.replace(/\/\*[\s\S]*?\*\/|([^\\:]|^)\/\/.*$/gm, '$1');
    }
    // Estilo Hash / Script (# ...)
    else if (['py', 'rb', 'sh', 'bash', 'zsh', 'yaml', 'yml', 'toml', 'dockerfile', 'tf', 'tfvars', 'ex', 'exs', 'r', 'jl', 'graphql', 'gql', 'podfile'].includes(ext)) {
        result = result.replace(/^\s*#.*$/gm, '');
    }
    // Estilo HTML / XML (<!-- ... -->)
    else if (['html', 'htm', 'xml', 'svg', 'md', 'mdx'].includes(ext)) {
        result = result.replace(/<!--[\s\S]*?-->/g, '');
    }
    // Estilo CSS (/* ... */ pero sin afectar // ya que no es válido en CSS estándar)
    else if (['css', 'scss', 'sass', 'less'].includes(ext)) {
        result = result.replace(/\/\*[\s\S]*?\*\//g, '');
    }

    return result.split('\n').filter(line => line.trim().length > 0).join('\n');
}

async function minifyCode(path, content) {
    const ext = path.toLowerCase().split('.').pop();
    try {
        if (['js', 'jsx', 'ts', 'tsx', 'mjs', 'cjs'].includes(ext)) {
            const result = await Terser.minify(content);
            return result.code || content;
        }
        else if (ext === 'css') {
            return csso.minify(content).css || content;
        }
        else if (ext === 'json') {
            return JSON.stringify(JSON.parse(content));
        }
        else if (['html', 'htm'].includes(ext)) {
            if (window.htmlMinifierTerser) {
                return htmlMinifierTerser.minify(content, {
                    collapseWhitespace: true,
                    removeComments: true,
                    minifyCSS: true,
                    minifyJS: true
                });
            }
        }
    } catch (e) {
        console.warn(`Minification failed for ${path}. Using original.`);
        return content;
    }
    return content;
}

function buildAsciiTree(filePaths) {
    const root = {};

    filePaths.forEach(path => {
        const parts = path.split('/');
        let current = root;
        parts.forEach((part, i) => {
            if (!current[part]) {
                current[part] = (i === parts.length - 1) ? null : {};
            }
            current = current[part];
        });
    });

    const lines = ["Project Structure:"];

    function walk(obj, prefix = "") {
        const keys = Object.keys(obj).sort((a, b) => {
            const aIsDir = obj[a] !== null;
            const bIsDir = obj[b] !== null;
            if (aIsDir && !bIsDir) return -1;
            if (!aIsDir && bIsDir) return 1;
            return a.localeCompare(b);
        });

        keys.forEach((key, i) => {
            const isLast = i === keys.length - 1;
            const connector = isLast ? "└── " : "├── ";
            lines.push(prefix + connector + key + (obj[key] === null ? "" : "/"));

            if (obj[key] !== null) {
                const newPrefix = prefix + (isLast ? "    " : "│   ");
                walk(obj[key], newPrefix);
            }
        });
    }

    walk(root);
    return lines.join("\n");
}